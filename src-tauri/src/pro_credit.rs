//! The pack licenses local tools. The optional server identity is separate
//! from exportable settings, and is never returned to the webview.
use crate::{platform::secrets, settings::Service, state::AppState};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, OnceLock,
    },
};
use tauri::{Manager, State, WebviewWindow};

static FILE: OnceLock<PathBuf> = OnceLock::new();
static BUSY: AtomicBool = AtomicBool::new(false);
pub fn init(app: &tauri::AppHandle) {
    if let Ok(dir) = app.path().app_local_data_dir() {
        let _ = FILE.set(dir.join("cloud-seat.dat"));
    }
}
#[derive(Serialize, Deserialize)]
pub struct Seat {
    pub device: String,
    pub account: String,
}
fn save(seat: &Seat) -> Result<(), String> {
    let text = serde_json::to_string(seat).map_err(|_| "credit.storage")?;
    let sealed = secrets::protect(&text).map_err(|_| "credit.storage")?;
    if !secrets::is_protected(&sealed) {
        return Err("credit.storage".into());
    }
    crate::storage::write_atomic(FILE.get().ok_or("credit.storage")?, sealed.as_bytes())
        .map_err(|_| "credit.storage".into())
}
fn load() -> Result<Option<Seat>, String> {
    let text = match std::fs::read_to_string(FILE.get().ok_or("credit.storage")?) {
        Ok(s) => s,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("credit.storage".into()),
    };
    if !secrets::is_protected(&text) {
        return Err("credit.storage".into());
    }
    let raw = secrets::reveal(&text).ok_or("credit.storage")?;
    serde_json::from_str(&raw)
        .map(Some)
        .map_err(|_| "credit.storage".into())
}
pub fn active() -> Result<Seat, String> {
    load()?
        .filter(|s| !s.account.is_empty())
        .ok_or_else(|| "credit.license".into())
}
struct Guard;
impl Drop for Guard {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::Release);
    }
}

#[tauri::command]
pub async fn pro_credit(
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    action: String,
    code: String,
) -> Result<Value, String> {
    if window.label() != crate::MAIN_LABEL || !crate::pro::has_ai_enhance() {
        return Err("credit.pack".into());
    }
    if state.settings().service() == Service::Offline {
        return Err("credit.offline".into());
    }
    if BUSY.swap(true, Ordering::Acquire) {
        return Err("credit.busy".into());
    }
    let _guard = Guard;
    if !matches!(
        action.as_str(),
        "activate" | "balance" | "redeem" | "release"
    ) || code.len() > 64
    {
        return Err("credit.invalid".into());
    }
    let mut seat = match load()? {
        Some(seat) => seat,
        None if action == "activate" => {
            let seat = Seat {
                device: secrets::random_token().map_err(|_| "credit.storage")?,
                account: String::new(),
            };
            save(&seat)?;
            seat
        }
        _ => return Err("credit.license".into()),
    };
    if action != "activate" && seat.account.is_empty() {
        return Err("credit.license".into());
    }
    let response = crate::baidu_doc::send(json!({"action":action,"code":code.trim()}), &seat).await;
    if action == "release"
        && (response.is_ok()
            || response
                .as_ref()
                .err()
                .is_some_and(|s| s == "credit.license"))
    {
        seat.account.clear();
        save(&seat)?;
        return Ok(json!({}));
    }
    let result = response?;
    if action == "activate" {
        seat.account = result["account"]
            .as_str()
            .filter(|s| s.len() == 64)
            .ok_or("credit.invalid")?
            .to_owned();
        save(&seat)?;
    }
    Ok(result)
}
