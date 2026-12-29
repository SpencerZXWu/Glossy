//! Explicit, bounded requests to selected built-in and personal services.
use crate::{
    pro,
    settings::{Service, Settings},
    state::AppState,
    translate::{self, Languages, TranslationResult},
    MAIN_LABEL,
};
use serde::Deserialize;
use std::{
    collections::HashMap,
    future::{poll_fn, Future},
    sync::{Arc, Mutex, OnceLock},
    task::Poll,
    time::Duration,
};
use tauri::{Emitter, Manager, State, WebviewWindow};
use tokio::sync::oneshot;

const MAX_PARALLEL: usize = 3;
type Jobs = HashMap<String, Option<oneshot::Sender<()>>>;

fn jobs() -> &'static Mutex<Jobs> {
    static JOBS: OnceLock<Mutex<Jobs>> = OnceLock::new();
    JOBS.get_or_init(Mutex::default)
}

pub(crate) struct Job(String);
impl Drop for Job {
    fn drop(&mut self) {
        if let Ok(mut running) = jobs().lock() {
            running.remove(&self.0);
        }
    }
}

pub(crate) fn begin(id: String) -> Result<(Job, oneshot::Receiver<()>), String> {
    let mut running = jobs().lock().map_err(|_| "compare.busy")?;
    if running.len() >= MAX_PARALLEL || running.contains_key(&id) {
        return Err("compare.busy".into());
    }
    let (send, receive) = oneshot::channel();
    running.insert(id.clone(), Some(send));
    Ok((Job(id), receive))
}

pub(crate) fn valid_id(id: &str) -> bool {
    id.len() == 36 && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

fn allowed(settings: &Settings, service: Service) -> bool {
    service == Service::Offline
        || (settings.service() != Service::Offline && settings.credentials_filled(service))
}

fn isolated(mut settings: Settings, service: Service) -> Result<Settings, String> {
    if !allowed(&settings, service) {
        return Err("compare.serviceUnavailable".into());
    }
    settings.set_service(service);
    settings.fallback_enabled = false;
    settings.glossary.enabled = false;
    Ok(settings)
}

fn main_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != MAIN_LABEL {
        return Err("compare.unavailable".into());
    }
    Ok(())
}

#[tauri::command]
pub fn compare_services(
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
) -> Result<Option<Vec<String>>, String> {
    main_only(&window)?;
    if !pro::has_compare() {
        return Ok(None);
    }
    let settings = state.settings();
    Ok(Some(
        Service::ALL
            .iter()
            .copied()
            .filter(|s| allowed(&settings, *s))
            .map(|s| s.id().to_owned())
            .collect(),
    ))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    id: String,
    service: Service,
    text: String,
    source_lang: String,
    target_lang: String,
    retry: bool,
}

#[tauri::command]
pub async fn compare_translate(
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    request: Request,
) -> Result<TranslationResult, String> {
    main_only(&window)?;
    if !pro::has_compare() {
        return Err("compare.unavailable".into());
    }
    let text = request.text.trim();
    if text.is_empty() || text.chars().count() > translate::MAX_TEXT_CHARS || !valid_id(&request.id)
    {
        return Err("compare.input".into());
    }
    if (request.source_lang != "auto"
        && !translate::languages::serves(request.service, &request.source_lang))
        || !translate::languages::serves(request.service, &request.target_lang)
        || request.target_lang == "auto"
    {
        return Err("compare.language".into());
    }
    let settings = isolated(state.settings(), request.service)?;
    let languages = Languages {
        source: Some(request.source_lang),
        target: Some(request.target_lang),
    };
    let (_job, mut cancelled) = begin(request.id)?;
    let save = |result| {
        let answer = nonempty(result)?;
        crate::history::record_as(
            window.app_handle(),
            &answer,
            settings.history_limit.min(state.settings().history_limit),
            "compare",
            None,
        );
        Ok(answer)
    };
    let translation = translate::translate_with_cache(text, &settings, &languages, request.retry);
    // Local inference runs on a blocking worker. Keep its slot until it exits,
    // even if the user discarded the result, to bound concurrent model work.
    if request.service == Service::Offline {
        let result = translation.await;
        if cancelled.try_recv().is_ok() {
            return Err("compare.cancelled".into());
        }
        return save(result?);
    }
    let mut translation = std::pin::pin!(translation);
    let result = tokio::time::timeout(
        Duration::from_secs(45),
        poll_fn(|cx| {
            if std::pin::Pin::new(&mut cancelled).poll(cx).is_ready() {
                return Poll::Ready(Err("compare.cancelled".into()));
            }
            translation.as_mut().poll(cx)
        }),
    )
    .await
    .map_err(|_| "compare.timeout")??;
    save(result)
}

fn nonempty(result: TranslationResult) -> Result<TranslationResult, String> {
    if result.translation.trim().is_empty() {
        return Err("compare.empty".into());
    }
    Ok(result)
}

#[tauri::command]
pub fn compare_keep(window: WebviewWindow, result: TranslationResult) -> Result<bool, String> {
    main_only(&window)?;
    let kept = crate::vocabulary::keep_if_new(window.app_handle(), &result);
    if kept {
        let _ = window.app_handle().emit("glossy://vocabulary", ());
    }
    Ok(kept)
}

#[tauri::command]
pub fn compare_cancel(window: WebviewWindow, id: String) -> Result<(), String> {
    main_only(&window)?;
    if let Some(sender) = jobs()
        .lock()
        .map_err(|_| "compare.busy")?
        .get_mut(&id)
        .and_then(Option::take)
    {
        let _ = sender.send(());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compare_accepts_builtins_but_respects_offline_and_credentials() {
        let mut settings = Settings::default();
        settings.set_service(Service::CloudBaidu);
        assert!(allowed(&settings, Service::CloudYoudao));
        assert!(allowed(&settings, Service::Google));
        assert!(!allowed(&settings, Service::ApiBaidu));
        let local = isolated(settings, Service::Offline).unwrap();
        assert!(!local.fallback_enabled);
        assert!(!local.glossary.enabled);
        assert!(Service::ALL
            .into_iter()
            .all(|service| service == Service::Offline || !allowed(&local, service)));
    }

    #[test]
    fn limits_concurrent_jobs_and_releases_the_slot_on_drop() {
        let slots: Vec<_> = (0..MAX_PARALLEL)
            .map(|i| begin(format!("test-{i}")).unwrap())
            .collect();
        assert!(begin("extra".into()).is_err());
        drop(slots);
        assert!(begin("extra".into()).is_ok());
    }
}
