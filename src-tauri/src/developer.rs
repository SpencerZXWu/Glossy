//! Only a verified, in-memory session grants access. Settings are not credentials.
use crate::{stats, subtitle, tray, MAIN_LABEL};
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{AppHandle, Manager, WebviewWindow};

const LIMIT: u64 = 5;
static SESSION: Mutex<Option<String>> = Mutex::new(None);
static VERIFYING: AtomicBool = AtomicBool::new(false);
pub fn active() -> bool {
    SESSION.lock().is_ok_and(|s| s.is_some())
}
pub fn require() -> Result<(), String> {
    active()
        .then_some(())
        .ok_or_else(|| "dev.locked".to_string())
}
fn path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|p| p.join("developer.failures"))
        .map_err(|_| "dev.storage".into())
}
fn remaining(file: &Path) -> Result<u64, String> {
    match file.metadata() {
        Ok(meta) if meta.is_file() => Ok(LIMIT.saturating_sub(meta.len())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(LIMIT),
        _ => Err("dev.storage".into()),
    }
}
fn record_failure(file: &Path) -> std::io::Result<()> {
    use std::io::Write;
    let mut log = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(file)?;
    log.write_all(b"x")?;
    log.sync_all()
}
#[tauri::command]
pub fn dev_remaining(app: AppHandle) -> Result<u64, String> {
    remaining(&path(&app)?)
}

struct Verification;
impl Drop for Verification {
    fn drop(&mut self) {
        VERIFYING.store(false, Ordering::Release);
    }
}

fn lock(app: &AppHandle) {
    if let Ok(mut session) = SESSION.lock() {
        *session = None;
    }
    subtitle::edit_cancel(app);
    subtitle::stop(app);
    tray::refresh(app);
}

#[tauri::command]
pub async fn dev_session(
    app: AppHandle,
    window: WebviewWindow,
    token: Option<String>,
) -> Result<bool, String> {
    if window.label() != MAIN_LABEL || VERIFYING.swap(true, Ordering::AcqRel) {
        return Err("dev.locked".into());
    }
    let _guard = Verification;
    let Some(token) = token else {
        lock(&app);
        return Ok(false);
    };
    if active() {
        return Ok(true);
    }
    let file = path(&app)?;
    if remaining(&file)? == 0 {
        return Err("dev.exhausted".into());
    }
    std::fs::create_dir_all(file.parent().ok_or("dev.storage")?).map_err(|_| "dev.storage")?;
    // Refuse verification if a denial could not be persisted.
    std::fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(&file)
        .map_err(|_| "dev.storage")?;
    match stats::report(&token).await {
        Ok(_) => {
            *SESSION.lock().map_err(|_| "dev.locked")? = Some(token);
            tray::refresh(&app);
            Ok(true)
        }
        Err(e) if e == stats::REFUSED => {
            record_failure(&file).map_err(|_| "dev.storage")?;
            Err(e)
        }
        Err(e) => Err(e),
    }
}

#[tauri::command]
pub async fn dev_stats(app: AppHandle, window: WebviewWindow) -> Result<serde_json::Value, String> {
    if window.label() != MAIN_LABEL {
        return Err("dev.locked".into());
    }
    let token = SESSION
        .lock()
        .map_err(|_| "dev.locked")?
        .clone()
        .ok_or("dev.locked")?;
    let result = stats::report(&token).await;
    if SESSION.lock().map_err(|_| "dev.locked")?.as_ref() != Some(&token) {
        return Err("dev.locked".into());
    }
    if matches!(
        result.as_ref().err().map(String::as_str),
        Some(stats::REFUSED | stats::CLOSED)
    ) {
        lock(&app);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn failures_persist_independently_of_preferences() {
        let file = std::env::temp_dir().join(format!("glossy-failures-{}", std::process::id()));
        assert_eq!(remaining(&file).unwrap(), LIMIT);
        for i in 1..=LIMIT {
            record_failure(&file).unwrap();
            assert_eq!(remaining(&file).unwrap(), LIMIT - i);
        }
        std::fs::remove_file(file).unwrap();
    }
}
