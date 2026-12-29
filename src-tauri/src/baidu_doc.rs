//! Baidu credentials and billing decisions stay on the Glossy relay.
use crate::{history, platform::secrets};
use crate::{
    settings::Service,
    state::AppState,
    translate::{api_baidu::baidu_target, cloud_endpoint},
};
use serde_json::{json, Value};
use std::{sync::Arc, time::Duration};
use tauri::{Manager, State, WebviewWindow};

pub(crate) async fn relay(body: Value) -> Result<Value, String> {
    send(body, &crate::pro_credit::active()?).await
}

pub(crate) async fn send(mut body: Value, seat: &crate::pro_credit::Seat) -> Result<Value, String> {
    body["account"] = json!(seat.account);
    let endpoint = cloud_endpoint()?;
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(55))
        .build()
        .map_err(|_| "network")?;
    let response = client
        .post(format!("{endpoint}/v1/baidu-llm"))
        .header("x-glossy-device", &seat.device)
        .json(&body)
        .send()
        .await
        .map_err(|_| "network")?;
    let ok = response.status().is_success();
    let mut result = response.json::<Value>().await.map_err(|_| "response")?;
    if !ok || !result["data"].is_object() {
        return Err(match result["code"].as_str() {
            Some(
                code @ ("license" | "seats" | "balance" | "daily" | "frozen" | "voucher" | "busy"),
            ) => return Err(format!("credit.{code}")),
            Some("document_failed") => "ai.docFailed",
            Some("quota") => "ai.quota",
            Some("disabled") | Some("not_found") => "ai.disabled",
            Some("pending") => "ai.pending",
            Some(code) if code.starts_with("redis_") => "ai.ledger",
            Some("baidu_network" | "baidu_timeout") => "ai.baiduNetwork",
            Some("baidu_response") => "ai.invalidResponse",
            Some(code) if code.starts_with("baidu_") => {
                let suffix = &code[6..];
                if (4..=8).contains(&suffix.len()) && suffix.bytes().all(|c| c.is_ascii_digit()) {
                    return Err(format!("ai.baidu.{suffix}"));
                }
                "ai.provider"
            }
            _ => "ai.relay",
        }
        .into());
    }
    Ok(result["data"].take())
}

// Only open the last validated relay result, never an address supplied by a webview.
static DOWNLOAD: std::sync::Mutex<Option<reqwest::Url>> = std::sync::Mutex::new(None);

fn download_url(raw: &str) -> Option<reqwest::Url> {
    let url = reqwest::Url::parse(raw).ok()?;
    (url.scheme() == "https"
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none())
    .then_some(url)
}

#[tauri::command]
pub async fn open_document_download(
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    job: Option<String>,
) -> Result<(), String> {
    if window.label() != crate::MAIN_LABEL || !crate::pro::has_documents() {
        return Err("locked".into());
    }
    if state.settings().service() == Service::Offline {
        return Err("credit.offline".into());
    }
    if let Some(job) = job {
        let (result, doc) = history::document(&job).ok_or("missing")?;
        if !secrets::is_protected(&doc.sealed) {
            return Err("missing".into());
        }
        let raw = secrets::reveal(&doc.sealed).ok_or("missing")?;
        let url = match doc.status.as_str() {
            "ready" => download_url(&raw).ok_or("download")?,
            "pending" => {
                let expiry = raw
                    .split('.')
                    .nth(1)
                    .and_then(|s| s.parse::<u128>().ok())
                    .unwrap_or(0);
                if expiry
                    <= std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis()
                {
                    history::update_document(window.app_handle(), &job, "expired", String::new());
                    return Err("expired".into());
                }
                check_result(
                    window.app_handle(),
                    &raw,
                    &result.source_lang,
                    &result.target_lang,
                )
                .await?
                .ok_or("pending")?
            }
            _ => return Err("missing".into()),
        };
        return crate::platform::desktop::open_url(url.as_str());
    }
    let url = DOWNLOAD
        .lock()
        .map_err(|_| "download")?
        .clone()
        .ok_or("download")?;
    crate::platform::desktop::open_url(url.as_str())
}

fn seal(raw: &str) -> Option<String> {
    secrets::protect(raw)
        .ok()
        .filter(|s| secrets::is_protected(s))
}

async fn check_result(
    app: &tauri::AppHandle,
    id: &str,
    from: &str,
    to: &str,
) -> Result<Option<reqwest::Url>, String> {
    let job = id.split('.').nth(2).ok_or("response")?;
    let data = relay(json!({"action":"result","from":from,"to":to,"id":id}))
        .await
        .map_err(|err| {
            let status = match err.as_str() {
                "ai.baidu.20101" => "expired",
                "ai.docFailed" => "failed",
                _ => return err,
            };
            history::update_document(app, job, status, String::new());
            err
        })?;
    if data["pending"] == true {
        return Ok(None);
    }
    let url = data["url"]
        .as_str()
        .and_then(download_url)
        .ok_or("response")?;
    if let Some(sealed) = seal(url.as_str()) {
        history::update_document(app, job, "ready", sealed);
    }
    Ok(Some(url))
}

#[tauri::command]
pub async fn document_baidu(
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    action: String,
    from: String,
    to: String,
    id: String,
    name: String,
    content: String,
) -> Result<Value, String> {
    if window.label() != crate::MAIN_LABEL || !crate::pro::has_documents() {
        return Err("locked".into());
    }
    let settings = state.settings();
    if settings.service() == Service::Offline {
        return Err("config".into());
    }

    let from = baidu_target(&from);
    let to = baidu_target(&to);
    if from == to
        || to == "auto"
        || [&from, &to]
            .iter()
            .any(|s| s.len() > 12 || !s.bytes().all(|c| c.is_ascii_lowercase()))
    {
        return Err("language".into());
    }
    if action == "upload" {
        if content.is_empty() || content.len() > 4 * 1024 * 1024 || name.len() > 1024 {
            return Err("format".into());
        }
    } else if !matches!(action.as_str(), "quote" | "translate" | "result")
        || id.is_empty()
        || id.len() > 1024
        || !content.is_empty()
    {
        return Err("response".into());
    }
    if action == "result" {
        let Some(url) = check_result(window.app_handle(), &id, &from, &to).await? else {
            return Ok(json!({"pending":true}));
        };
        *DOWNLOAD.lock().map_err(|_| "download")? = Some(url);
        return Ok(json!({"ready":true}));
    }
    let data =
        relay(json!({"action":action,"from":from,"to":to,"id":id,"name":name,"content":content}))
            .await?;
    let data = validate(&action, data)?;
    let limit = settings.history_limit.min(state.settings().history_limit);
    if action == "translate" && limit > 0 {
        let ticket = data["id"].as_str().ok_or("response")?;
        if let (Some(job), Some(sealed)) = (ticket.split('.').nth(2), seal(ticket)) {
            let mut result = crate::translate::TranslationResult::new(
                crate::classify::Kind::Sentence,
                "baidu",
                &name,
                &to,
            );
            result.source_lang = from;
            history::record_as(
                window.app_handle(),
                &result,
                limit,
                "document",
                Some(history::Document {
                    job: job.into(),
                    status: "pending".into(),
                    sealed,
                }),
            );
        }
    }
    Ok(data)
}

fn validate(action: &str, data: Value) -> Result<Value, String> {
    match action {
        "upload" | "translate" if data["id"].as_str().is_some_and(|s| !s.is_empty()) => Ok(data),
        "quote" if data["amount"] == 0 && data["chars"].as_u64().is_some() => Ok(data),
        _ => Err("response".into()),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn local_download_uses_windows_protection() {
        let raw = "https://example.org/report?signature=private";
        let protected = seal(raw).expect("Windows should seal the link");
        assert!(!protected.contains("private"));
        assert_eq!(secrets::reveal(&protected).as_deref(), Some(raw));
    }

    #[test]
    fn only_open_https_document_results() {
        let signed = "https://example.com/a.pdf?sig=x%2By&expires=123";
        assert_eq!(download_url(signed).unwrap().as_str(), signed);
        for bad in [
            "file:///test",
            "javascript:void(0)",
            "http://example.com",
            "https://user@example.com",
        ] {
            assert!(download_url(bad).is_none());
        }
    }
    #[test]
    fn quote_never_assumes_free() {
        assert!(validate("quote", json!({"chars":20})).is_err());
        assert!(validate("quote", json!({"chars":20,"amount":15})).is_err());
        assert!(validate("quote", json!({"chars":20,"amount":0})).is_ok());
        assert!(download_url("file:///test").is_none());
    }
}
