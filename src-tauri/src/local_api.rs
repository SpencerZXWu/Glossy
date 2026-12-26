//! Opt-in loopback trigger. Never returns translations or uses public cloud credentials.
use crate::{
    platform,
    settings::{Service, Settings},
    state::AppState,
    translate, MAIN_LABEL,
};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State, WebviewWindow};

const ADDRESS: &str = "127.0.0.1:60828";
const MAX_WIRE: usize = 24 * 1024;
static RUNTIME: Mutex<Option<Runtime>> = Mutex::new(None);
static BUSY: AtomicBool = AtomicBool::new(false);
static GENERATION: AtomicU64 = AtomicU64::new(0);
struct Runtime {
    stop: Arc<AtomicBool>,
    thread: std::thread::JoinHandle<()>,
}
#[derive(Clone, Serialize, Deserialize)]
struct Config {
    enabled: bool,
    service: Service,
    token: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    enabled: bool,
    listening: bool,
    service: Service,
    address: &'static str,
}

fn permitted(service: Service) -> bool {
    matches!(
        service,
        Service::Offline
            | Service::ApiOpenAi
            | Service::ApiDeepseek
            | Service::ApiQwen
            | Service::ApiZhipu
            | Service::ApiMoonshot
            | Service::ApiSiliconflow
    )
}
fn path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|p| p.join("local-api.json"))
        .map_err(|e| e.to_string())
}
fn load(app: &AppHandle) -> Result<Config, String> {
    let path = path(app)?;
    match std::fs::read_to_string(path) {
        Ok(raw) => {
            let mut c: Config =
                serde_json::from_str(&raw).map_err(|_| "Local API configuration is unreadable.")?;
            c.token = platform::secrets::reveal(&c.token)
                .ok_or("Could not unlock the local API token.")?;
            if !permitted(c.service) || c.token.len() != 43 {
                return Err("Invalid local API configuration.".into());
            }
            Ok(c)
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            let token = platform::secrets::random_token()?;
            let c = Config {
                enabled: false,
                service: Service::Offline,
                token,
            };
            save(app, &c)?;
            Ok(c)
        }
        Err(e) => Err(e.to_string()),
    }
}
fn save(app: &AppHandle, c: &Config) -> Result<(), String> {
    let mut stored = c.clone();
    stored.token = platform::secrets::protect(&c.token)?;
    let path = path(app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(
        path,
        serde_json::to_vec(&stored).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())
}
fn check_window(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == MAIN_LABEL {
        Ok(())
    } else {
        Err("Local API settings access denied.".into())
    }
}
#[tauri::command]
pub fn local_api_status(app: AppHandle, window: WebviewWindow) -> Result<Status, String> {
    check_window(&window)?;
    let c = load(&app)?;
    Ok(Status {
        enabled: c.enabled,
        listening: RUNTIME
            .lock()
            .map_err(|_| "Local API busy.")?
            .as_ref()
            .is_some_and(|r| !r.thread.is_finished()),
        service: c.service,
        address: ADDRESS,
    })
}
#[tauri::command]
pub fn local_api_copy_token(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    check_window(&window)?;
    let c = load(&app)?;
    platform::clipboard::write_text(&c.token)
        .then_some(())
        .ok_or_else(|| "Could not copy the local API token.".into())
}
#[tauri::command]
pub async fn local_api_configure(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    enabled: bool,
    service: Service,
) -> Result<(), String> {
    check_window(&window)?;
    if !permitted(service) || (enabled && !state.settings().credentials_filled(service)) {
        return Err("Choose Offline or configure and enable your own AI API first.".into());
    }
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut c = load(&app)?;
        c.enabled = enabled;
        c.service = service;
        replace(&app, &state, &c)?;
        if let Err(error) = save(&app, &c) {
            stop()?;
            return Err(error);
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}
fn stop() -> Result<(), String> {
    GENERATION.fetch_add(1, Ordering::SeqCst);
    if let Some(runtime) = RUNTIME.lock().map_err(|_| "Local API busy.")?.take() {
        runtime.stop.store(true, Ordering::SeqCst);
        let _ = runtime.thread.join();
    }
    Ok(())
}
pub fn start(app: &AppHandle, state: &Arc<AppState>) {
    if let Err(error) = load(app).and_then(|c| replace(app, state, &c)) {
        crate::log::note!("Local API unavailable: {error}");
    }
}
fn replace(app: &AppHandle, state: &Arc<AppState>, config: &Config) -> Result<(), String> {
    stop()?;
    if !config.enabled {
        return Ok(());
    }
    let listener = TcpListener::bind(ADDRESS)
        .map_err(|_| "Port 60828 is already in use. Local API was not started.")?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    let stopped = stop.clone();
    let app = app.clone();
    let state = state.clone();
    let c = config.clone();
    let generation = GENERATION.load(Ordering::SeqCst);
    let thread = std::thread::spawn(move || {
        let mut last = None;
        while !stopped.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((mut stream, peer)) => {
                    if !peer.ip().is_loopback() {
                        continue;
                    }
                    let _ = stream.set_nonblocking(false);
                    let request =
                        read_request(&mut stream).and_then(|bytes| parse(&bytes, &c.token));
                    let (status, body) = match request {
                        Ok(None) => (200, "{\"ok\":true}"),
                        Ok(Some(text)) => {
                            if last.is_some_and(|at: Instant| at.elapsed() < Duration::from_secs(1))
                                || BUSY.swap(true, Ordering::SeqCst)
                            {
                                (429, "{\"error\":\"busy\"}")
                            } else {
                                last = Some(Instant::now());
                                dispatch(&app, &state, text, c.service, generation);
                                (202, "{\"accepted\":true}")
                            }
                        }
                        Err(code) => (code, "{\"error\":\"request_rejected\"}"),
                    };
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(1)));
                    let _=write!(stream,"HTTP/1.1 {status} Response\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {}\r\n\r\n{body}",body.len());
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(40))
                }
                Err(_) => break,
            }
        }
    });
    *RUNTIME.lock().map_err(|_| "Local API busy.")? = Some(Runtime { stop, thread });
    Ok(())
}
fn read_request(stream: &mut TcpStream) -> Result<Vec<u8>, u16> {
    let deadline = Instant::now() + Duration::from_secs(2);
    let mut bytes = Vec::new();
    let mut chunk = [0u8; 1024];
    loop {
        if Instant::now() >= deadline {
            return Err(408);
        }
        stream
            .set_read_timeout(Some(deadline.saturating_duration_since(Instant::now())))
            .map_err(|_| 400u16)?;
        let count = stream.read(&mut chunk).map_err(|_| 408u16)?;
        if count == 0 {
            return Err(400);
        }
        bytes.extend_from_slice(&chunk[..count]);
        if bytes.len() > MAX_WIRE {
            return Err(413);
        }
        if let Some(end) = bytes.windows(4).position(|p| p == b"\r\n\r\n") {
            if end > 8192 {
                return Err(431);
            }
            let headers = std::str::from_utf8(&bytes[..end]).map_err(|_| 400u16)?;
            let size = body_size(headers)?;
            if bytes.len() >= end + 4 + size {
                return Ok(bytes);
            }
        } else if bytes.len() > 8192 {
            return Err(431);
        }
    }
}
fn body_size(headers: &str) -> Result<usize, u16> {
    let mut size = None;
    for line in headers.split("\r\n").skip(1) {
        let (key, value) = line.split_once(':').ok_or(400u16)?;
        if key.eq_ignore_ascii_case("transfer-encoding") {
            return Err(400);
        }
        if key.eq_ignore_ascii_case("content-length") {
            if size.is_some() {
                return Err(400);
            }
            size = Some(value.trim().parse::<usize>().map_err(|_| 400u16)?);
        }
    }
    let size = size.unwrap_or(0);
    if size > 16384 {
        return Err(413);
    }
    Ok(size)
}
fn parse(bytes: &[u8], token: &str) -> Result<Option<String>, u16> {
    let end = bytes
        .windows(4)
        .position(|p| p == b"\r\n\r\n")
        .ok_or(400u16)?;
    let headers = std::str::from_utf8(&bytes[..end]).map_err(|_| 400u16)?;
    let size = body_size(headers)?;
    if bytes.len() != end + 4 + size {
        return Err(400);
    }
    let mut lines = headers.split("\r\n");
    let request = lines.next().ok_or(400u16)?;
    let mut auth = None;
    let mut host = None;
    let mut kind = "";
    for line in lines {
        let (key, value) = line.split_once(':').ok_or(400u16)?;
        let value = value.trim();
        if key.eq_ignore_ascii_case("origin") || key.eq_ignore_ascii_case("sec-fetch-site") {
            return Err(403);
        }
        if key.eq_ignore_ascii_case("authorization") {
            if auth.is_some() {
                return Err(400);
            }
            auth = Some(value);
        }
        if key.eq_ignore_ascii_case("host") {
            if host.is_some() {
                return Err(400);
            }
            host = Some(value);
        }
        if key.eq_ignore_ascii_case("content-type") {
            kind = value;
        }
    }
    if host != Some(ADDRESS) {
        return Err(403);
    }
    let expected = format!("Bearer {token}");
    let supplied = auth.unwrap_or("");
    let equal = supplied.len() == expected.len()
        && supplied
            .bytes()
            .zip(expected.bytes())
            .fold(0u8, |diff, (a, b)| diff | (a ^ b))
            == 0;
    if !equal {
        return Err(401);
    }
    if request == "GET /health HTTP/1.1" && size == 0 {
        return Ok(None);
    }
    if !matches!(
        request,
        "POST /translate HTTP/1.1" | "POST /v1/translate HTTP/1.1"
    ) {
        return Err(404);
    }
    let text = if kind.split(';').next() == Some("application/json") {
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields)]
        struct Input {
            text: String,
        }
        serde_json::from_slice::<Input>(&bytes[end + 4..])
            .map_err(|_| 400u16)?
            .text
    } else if kind.split(';').next() == Some("text/plain") {
        std::str::from_utf8(&bytes[end + 4..])
            .map_err(|_| 400u16)?
            .to_string()
    } else {
        return Err(415);
    };
    if text.trim().is_empty() || text.chars().count() > translate::MAX_TEXT_CHARS {
        return Err(413);
    }
    Ok(Some(text))
}
struct Busy;
impl Drop for Busy {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}
fn dispatch(
    app: &AppHandle,
    state: &Arc<AppState>,
    text: String,
    service: Service,
    generation: u64,
) {
    let app = app.clone();
    let state = state.clone();
    tauri::async_runtime::spawn(async move {
        let _busy = Busy;
        let settings = trigger_settings(state.settings(), service);
        let result = if permitted(service) && settings.credentials_filled(service) {
            translate::translate(&text, &settings, &translate::Languages::default()).await
        } else {
            Err(
                "The configured personal AI service is unavailable. Check Local API settings."
                    .into(),
            )
        };
        if generation != GENERATION.load(Ordering::SeqCst) {
            return;
        }
        match result {
            Ok(mut result) => {
                // Trigger-only integration: no remote dictionary, unit, or sentence enrichment.
                result.kind = "sentence".into();
                result.meanings.clear();
                result.pairs.clear();
                result.conversions.clear();
                let (x, y) = platform::desktop::cursor_pos();
                crate::popup::reveal_result(&app, &state, result, None, (x as f64, y as f64));
            }
            Err(error) => crate::popup::fail(&app, &error),
        }
    });
}

fn trigger_settings(mut settings: Settings, service: Service) -> Settings {
    settings.set_service(service);
    settings.fallback_enabled = false;
    settings.units_enabled = false;
    settings.word_sentence = false;
    settings
}

#[cfg(test)]
mod tests {
    use super::*;
    fn request(body: &str, kind: &str, extra: &str) -> Vec<u8> {
        format!("POST /translate HTTP/1.1\r\nHost: {ADDRESS}\r\nAuthorization: Bearer test-token\r\nContent-Type: {kind}\r\nContent-Length: {}\r\n{extra}\r\n{body}",body.len()).into_bytes()
    }
    #[test]
    fn trigger_is_bounded_authenticated_and_not_a_browser_or_proxy_endpoint() {
        let raw = request("first\nsecond", "text/plain", "");
        assert_eq!(parse(&raw, "test-token").unwrap().unwrap(), "first\nsecond");
        assert_eq!(parse(&raw, "wrong").unwrap_err(), 401);
        assert_eq!(
            parse(
                &request("text", "text/plain", "Origin: https://example.com\r\n"),
                "test-token"
            )
            .unwrap_err(),
            403
        );
        assert_eq!(
            parse(
                &request(
                    r#"{"text":"hello","service":"cloud-baidu"}"#,
                    "application/json",
                    ""
                ),
                "test-token"
            )
            .unwrap_err(),
            400
        );
        assert!(parse(&request(&"x".repeat(1801), "text/plain", ""), "test-token").is_err());
        assert!(parse(
            &request("text", "text/plain", "Content-Length: 4\r\n"),
            "test-token"
        )
        .is_err());
        assert!(permitted(Service::Offline));
        assert!(permitted(Service::ApiDeepseek));
        assert!(!permitted(Service::CloudDeepSeek));
        assert!(!permitted(Service::ApiBaidu));
    }

    #[test]
    fn local_trigger_cannot_fall_back_to_public_cloud_or_enable_enrichment() {
        let original = Settings::default();
        assert!(original.fallback_enabled);
        let local = trigger_settings(original.clone(), Service::Offline);
        assert_eq!(local.service, Service::Offline);
        assert!(!local.fallback_enabled);
        assert!(!local.units_enabled);
        assert!(!local.word_sentence);
        assert!(original.fallback_enabled);
        for service in Service::ALL {
            if permitted(service) {
                assert!(service == Service::Offline || service.id().starts_with("api-"));
            }
        }
    }

    #[test]
    fn socket_reader_accepts_split_utf8_body_and_rejects_ambiguous_lengths() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let raw = request("第一行\nsecond", "text/plain; charset=utf-8", "");
        let split = raw.len() - 7;
        let writer = std::thread::spawn(move || {
            let mut client = TcpStream::connect(address).unwrap();
            client.write_all(&raw[..split]).unwrap();
            std::thread::sleep(Duration::from_millis(10));
            client.write_all(&raw[split..]).unwrap();
        });
        let (mut stream, _) = listener.accept().unwrap();
        let received = read_request(&mut stream).unwrap();
        assert_eq!(
            parse(&received, "test-token").unwrap().unwrap(),
            "第一行\nsecond"
        );
        writer.join().unwrap();
        assert_eq!(
            body_size("POST /translate HTTP/1.1\r\nContent-Length: 1\r\nContent-Length: 2"),
            Err(400)
        );
        assert_eq!(
            body_size("POST /translate HTTP/1.1\r\nTransfer-Encoding: chunked"),
            Err(400)
        );
    }
}
