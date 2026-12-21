use crate::translate::TranslationResult;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
static RESULT: Mutex<Option<TranslationResult>> = Mutex::new(None);

#[tauri::command]
pub fn reading_open(app: AppHandle, result: TranslationResult) -> Result<(), String> {
    let window = app
        .get_webview_window("reader")
        .ok_or("Reading window unavailable")?;
    *RESULT.lock().map_err(|_| "Reading window unavailable")? = Some(result);
    window
        .emit("glossy://reading", ())
        .map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}
#[tauri::command]
pub fn reading_result() -> Option<TranslationResult> {
    RESULT.lock().ok().and_then(|r| r.clone())
}
#[tauri::command]
pub fn reading_pin(app: AppHandle, pinned: bool) -> Result<(), String> {
    app.get_webview_window("reader")
        .ok_or("Reading window unavailable")?
        .set_always_on_top(pinned)
        .map_err(|e| e.to_string())
}
