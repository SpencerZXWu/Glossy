//! App-specific overrides resolved at the origin of a popup.
use crate::{
    platform::desktop,
    pro,
    settings::{self, Service, Settings},
    storage, translate, MAIN_LABEL,
};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

static PROFILES: Mutex<Vec<Profile>> = Mutex::new(Vec::new());

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    path: String,
    service: Option<Service>,
    source_lang: Option<String>,
    target_lang: Option<String>,
    library: Option<String>,
    selection: bool,
}

#[derive(Clone)]
pub struct Scoped {
    pub settings: Settings,
    pub source: Option<String>,
    pub target: Option<String>,
    pub name: String,
}

fn data_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join("app-profiles.json"))
        .map_err(|_| "profiles.storage".into())
}

pub fn init(app: &AppHandle) {
    let Ok(path) = data_path(app) else { return };
    let Ok(bytes) = std::fs::read(path) else {
        return;
    };
    if bytes.len() > 256 * 1024 {
        return;
    }
    if let Ok(profiles) = serde_json::from_slice::<Vec<Profile>>(&bytes) {
        if validate(&profiles).is_ok() {
            if let Ok(mut stored) = PROFILES.lock() {
                *stored = profiles;
            }
        }
    }
}

fn path_key(path: &str) -> String {
    path.replace('/', "\\").to_lowercase()
}

fn validate(profiles: &[Profile]) -> Result<(), String> {
    let mut paths = std::collections::HashSet::new();
    if profiles.len() > 50 {
        return Err("profiles.invalid".into());
    }
    for p in profiles {
        if p.path.len() > 2048
            || !std::path::Path::new(&p.path).is_absolute()
            || !p.path.to_ascii_lowercase().ends_with(".exe")
            || p.path.chars().any(char::is_control)
            || !paths.insert(path_key(&p.path))
            || p.source_lang
                .as_deref()
                .is_some_and(|l| l != "auto" && !translate::languages::ALL.contains(&l))
            || p.target_lang
                .as_deref()
                .is_some_and(|l| !translate::languages::ALL.contains(&l))
            || p.library.as_ref().is_some_and(|id| id.len() > 80)
        {
            return Err("profiles.invalid".into());
        }
    }
    Ok(())
}

fn resolve(profile: &Profile, base: &Settings) -> Scoped {
    let mut settings = base.clone();
    if base.service() != Service::Offline {
        if let Some(service) = profile.service {
            settings.set_service(service);
            // An explicit profile provider must never fall through to a different account.
            settings.fallback_enabled = false;
        }
    }
    if settings.service() == Service::Offline {
        settings.fallback_enabled = false;
        settings.word_sentence = false;
    }
    if let Some(library) = &profile.library {
        settings.glossary.enabled = settings
            .glossary
            .libraries
            .iter()
            .any(|lib| &lib.id == library && lib.enabled != Some(false));
        settings.glossary.libraries.retain(|lib| &lib.id == library);
        if settings.glossary.enabled {
            settings.glossary.active_id.clone_from(library);
        }
    }
    Scoped {
        settings,
        source: profile.source_lang.clone(),
        target: profile.target_lang.clone(),
        name: profile
            .path
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or(&profile.path)
            .into(),
    }
}

pub fn capture(settings: &Settings, owner: desktop::Handle) -> Option<(Scoped, bool)> {
    if PROFILES.lock().ok()?.is_empty() {
        return None;
    }
    let path = desktop::process_path(owner)?;
    let name = path.rsplit(['\\', '/']).next()?;
    if settings::ignores_process(&settings.ignored_apps, name) {
        return None;
    }
    let profile = PROFILES
        .lock()
        .ok()?
        .iter()
        .find(|p| path_key(&p.path) == path_key(&path))?
        .clone();
    if !pro::has_app_profiles() {
        return None;
    }
    Some((resolve(&profile, settings), profile.selection))
}

fn access(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != MAIN_LABEL || !pro::has_app_profiles() {
        return Err("profiles.unavailable".into());
    }
    Ok(())
}

#[tauri::command]
pub fn app_profiles_list(window: WebviewWindow) -> Result<Vec<Profile>, String> {
    access(&window)?;
    PROFILES
        .lock()
        .map(|profiles| profiles.clone())
        .map_err(|_| "profiles.storage".into())
}

#[tauri::command]
pub fn app_profiles_save(
    app: AppHandle,
    window: WebviewWindow,
    profiles: Vec<Profile>,
) -> Result<(), String> {
    access(&window)?;
    validate(&profiles)?;
    let mut current = PROFILES.lock().map_err(|_| "profiles.storage")?;
    let bytes = serde_json::to_vec(&profiles).map_err(|_| "profiles.storage")?;
    storage::write_atomic(&data_path(&app)?, &bytes).map_err(|_| "profiles.storage")?;
    *current = profiles;
    Ok(())
}

#[tauri::command]
pub async fn app_profiles_pick(
    app: AppHandle,
    window: WebviewWindow,
) -> Result<Option<String>, String> {
    access(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Windows executable", &["exe"])
            .blocking_pick_file()
            .and_then(|file| file.into_path().ok())
            .map(|path| path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|_| "profiles.storage".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_overrides_are_local_to_capture_and_keep_offline_private() {
        let mut base = Settings::default();
        base.set_service(Service::Offline);
        let profile = Profile {
            path: r"C:\Tools\editor.exe".into(),
            service: Some(Service::CloudBaidu),
            source_lang: Some("en".into()),
            target_lang: Some("zh-CN".into()),
            library: Some("deleted".into()),
            selection: false,
        };
        assert!(validate(std::slice::from_ref(&profile)).is_ok());
        assert!(validate(&[
            profile.clone(),
            Profile {
                path: r"c:/tools/EDITOR.EXE".into(),
                ..profile.clone()
            }
        ])
        .is_err());
        let scoped = resolve(&profile, &base);
        assert_eq!(scoped.settings.service(), Service::Offline);
        assert!(!scoped.settings.fallback_enabled);
        assert!(!scoped.settings.glossary.enabled);
        assert_eq!(scoped.target.as_deref(), Some("zh-CN"));
        assert_eq!(base.service(), Service::Offline);
        let mut online = base.clone();
        online.set_service(Service::CloudYoudao);
        let scoped = resolve(&profile, &online);
        assert_eq!(scoped.settings.service(), Service::CloudBaidu);
        assert_eq!(online.service(), Service::CloudYoudao);
        assert!(!scoped.settings.fallback_enabled);
    }
}
