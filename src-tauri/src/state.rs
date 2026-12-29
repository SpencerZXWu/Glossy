//! Shared application state.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use crate::settings::Settings;

pub struct AppState {
    pub popup_profile: Mutex<Option<crate::app_profiles::Scoped>>,
    pub settings: Mutex<Settings>,
    /// Screen point the popup is anchored to, normally the mouse up position.
    pub anchor: Mutex<Option<(f64, f64)>>,
    /// Whether the global mouse hook is installed.
    pub hooked: AtomicBool,
    pub hook_error: Mutex<Option<String>>,
}

impl AppState {
    pub fn new(settings: Settings) -> Self {
        AppState {
            popup_profile: Mutex::new(None),
            settings: Mutex::new(settings),
            anchor: Mutex::new(None),
            hooked: AtomicBool::new(false),
            hook_error: Mutex::new(None),
        }
    }

    pub fn popup_profile(&self) -> Option<crate::app_profiles::Scoped> {
        self.popup_profile
            .lock()
            .ok()
            .and_then(|value| value.clone())
    }
    pub fn set_popup_profile(&self, profile: Option<crate::app_profiles::Scoped>) {
        if let Ok(mut value) = self.popup_profile.lock() {
            *value = profile;
        }
    }

    pub fn settings(&self) -> Settings {
        let mut settings = self
            .settings
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default();
        settings.developer_mode = crate::developer::active();
        settings
    }

    pub fn set_settings(&self, settings: Settings) {
        if let Ok(mut guard) = self.settings.lock() {
            *guard = settings;
        }
    }

    pub fn anchor(&self) -> Option<(f64, f64)> {
        self.anchor.lock().ok().and_then(|guard| *guard)
    }

    pub fn set_anchor(&self, anchor: (f64, f64)) {
        if let Ok(mut guard) = self.anchor.lock() {
            *guard = Some(anchor);
        }
    }

    pub fn set_hook_error(&self, message: String) {
        if let Ok(mut guard) = self.hook_error.lock() {
            *guard = Some(message);
        }
        self.hooked.store(false, Ordering::Relaxed);
    }
}
