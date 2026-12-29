//! Offline signed Pro packs. A pack is a PE image with a signed version trailer.
use crate::{glossary::Library, storage, translate, MAIN_LABEL};
use std::{
    fs::{File, OpenOptions},
    io::{Read, Write},
    os::windows::{fs::OpenOptionsExt, process::CommandExt},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Mutex, OnceLock},
};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
const TRAILER: &[u8] = b"GLOSSY:5:terminology:1";
const APP_PROFILES: &[u8] = b"GLOSSY:cap:app-profiles:1";
const COMPARE: &[u8] = b"GLOSSY:cap:compare:1";
const AI_ENHANCE: &[u8] = b"GLOSSY:cap:ai-enhance:1";
const DOCUMENTS: &[u8] = b"GLOSSY:cap:documents:1";
const MAX: u64 = 16 * 1024 * 1024;
static PATH: OnceLock<PathBuf> = OnceLock::new();
static CHANGE: Mutex<()> = Mutex::new(());
pub fn init(app: &AppHandle) {
    if let Ok(dir) = app.path().app_local_data_dir() {
        // Stable protocol path, independent of the client or installer version.
        let path = dir.join("Extensions/terminology-5.exe");
        if preserve(&path).is_err() {
            crate::log::note!("Could not verify or preserve the installed Glossy Pro extension");
        }
        let _ = PATH.set(path);
    }
}
fn backup(path: &Path) -> PathBuf {
    path.with_file_name("installed.glossypack")
}

// A missing executable can be restored. Never replace a present, invalid file
// silently or execute backup bytes before signature verification.
fn preserve(path: &Path) -> Result<(), String> {
    let copy = backup(path);
    if path.try_exists().map_err(|_| "read")? {
        let (_, raw) = checked(path)?;
        if !checked(&copy).is_ok_and(|(_, old)| old == raw) {
            storage::write_atomic(&copy, &raw).map_err(|_| "write")?;
        }
    } else if copy.try_exists().map_err(|_| "read")? {
        install(&copy, path)?;
    }
    Ok(())
}

pub fn before_update() -> Result<(), String> {
    let _guard = CHANGE.lock().map_err(|_| "busy")?;
    if let Some(path) = PATH.get() {
        preserve(path)?;
    }
    Ok(())
}

fn remove_file(path: &Path) -> Result<(), String> {
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("write".into()),
    }
}

fn uninstall(path: &Path) -> Result<(), String> {
    remove_file(&backup(path))?;
    remove_file(path)
}

fn verify(raw: &[u8]) -> bool {
    if raw.len() < 64 + TRAILER.len() || !raw.starts_with(b"MZ") {
        return false;
    }
    let (payload, sig) = raw.split_at(raw.len() - 64);
    payload.ends_with(TRAILER)
        && ring::signature::UnparsedPublicKey::new(
            &ring::signature::ED25519,
            include_bytes!("pro.pub"),
        )
        .verify(payload, sig)
        .is_ok()
}
fn checked(path: &Path) -> Result<(File, Vec<u8>), String> {
    // Keep this handle open through CreateProcess, denying concurrent writes/deletion.
    let file = OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(path)
        .map_err(|_| "read")?;
    if !file.metadata().map_err(|_| "read")?.is_file() {
        return Err("read".into());
    }
    let mut raw = Vec::new();
    (&file)
        .take(MAX + 1)
        .read_to_end(&mut raw)
        .map_err(|_| "read")?;
    if raw.len() as u64 > MAX || !verify(&raw) {
        return Err("signature".into());
    }
    Ok((file, raw))
}
// V1 trailers are cumulative. Append new capabilities at the front of the
// signed suffix. Neither client semver nor the downloaded filename is an ABI.
fn capability_count(raw: &[u8]) -> usize {
    let mut prefix = &raw[..raw.len() - 64 - TRAILER.len()];
    let mut count = 0;
    for tag in [APP_PROFILES, COMPARE, AI_ENHANCE, DOCUMENTS] {
        let Some(rest) = prefix.strip_suffix(tag) else {
            break;
        };
        prefix = rest;
        count += 1;
    }
    count
}

fn supports(required: usize) -> bool {
    PATH.get()
        .and_then(|path| checked(path).ok())
        .is_some_and(|(_, raw)| capability_count(&raw) >= required)
}

pub fn has_app_profiles() -> bool {
    supports(1)
}
pub fn has_compare() -> bool {
    supports(2)
}
pub fn has_ai_enhance() -> bool {
    supports(3)
}
pub fn has_documents() -> bool {
    supports(4)
}

#[tauri::command]
pub fn pro_capabilities(window: WebviewWindow) -> Result<bool, String> {
    main_only(&window)?;
    Ok(has_app_profiles())
}
// Distinguish a free installation from a slow startup or a temporarily locked pack.
// One verified read gives the sidebar a consistent set of capabilities.
fn workspace_level(path: &Path) -> Result<Option<usize>, String> {
    if !path.try_exists().map_err(|_| "read")? {
        if !backup(path).try_exists().map_err(|_| "read")? {
            return Ok(None);
        }
        preserve(path)?;
    }
    let (_, raw) = checked(path)?;
    Ok(Some(capability_count(&raw)))
}

#[tauri::command]
pub async fn pro_workspace(window: WebviewWindow) -> Result<Option<usize>, String> {
    main_only(&window)?;
    tauri::async_runtime::spawn_blocking(|| {
        let _guard = CHANGE.lock().map_err(|_| "busy")?;
        let path = PATH.get().ok_or("starting")?;
        workspace_level(path)
    })
    .await
    .map_err(|_| "read".to_string())?
}

fn install(source: &Path, dest: &Path) -> Result<(), String> {
    let (_, raw) = checked(source)?;
    storage::write_atomic(dest, &raw).map_err(|_| "write".to_string())
}
fn main_only(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != MAIN_LABEL {
        return Err("denied".into());
    }
    Ok(())
}
#[tauri::command]
pub fn pro_status(window: WebviewWindow) -> Result<bool, String> {
    main_only(&window)?;
    Ok(PATH.get().is_some_and(|p| checked(p).is_ok()))
}

#[derive(serde::Serialize)]
pub struct GlossaryPreview {
    exact: Option<String>,
    terms: Vec<crate::glossary::MatchedTerm>,
}

#[tauri::command]
pub async fn pro_glossary_preview(
    window: WebviewWindow,
    library: Library,
    text: String,
) -> Result<GlossaryPreview, String> {
    main_only(&window)?;
    if text.trim().is_empty() || text.chars().count() > 1800 {
        return Err("glossary_invalid".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let target = library.target_lang.clone();
        let glossary = crate::glossary::Glossary {
            enabled: true,
            active_id: library.id.clone(),
            libraries: vec![Library {
                enabled: Some(true),
                ..library
            }],
        };
        glossary.validate()?;
        if !PATH.get().is_some_and(|p| checked(p).is_ok()) {
            return Err("signature".into());
        }
        let exact = glossary.exact(&text, "auto", &target);
        let terms = if exact.is_none() {
            glossary.matched(&text, "auto", &target)
        } else {
            Vec::new()
        };
        Ok(GlossaryPreview { exact, terms })
    })
    .await
    .map_err(|_| "glossary_invalid".to_string())?
}
#[tauri::command]
pub async fn pro_install(app: AppHandle, window: WebviewWindow) -> Result<bool, String> {
    main_only(&window)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .add_filter("Glossy Pro", &["glossypack"])
            .blocking_pick_file()
        else {
            return Ok(false);
        };
        let source = file.into_path().map_err(|_| "read")?;
        let _guard = CHANGE.lock().map_err(|_| "busy")?;
        let path = PATH.get().ok_or("write")?;
        install(&source, path)?;
        if preserve(path).is_err() {
            crate::log::note!("Could not back up the installed extension");
        }
        translate::clear_cache();
        Ok(true)
    })
    .await
    .map_err(|_| "write")?
}
#[tauri::command]
pub fn pro_remove(window: WebviewWindow) -> Result<(), String> {
    main_only(&window)?;
    let _guard = CHANGE.lock().map_err(|_| "busy")?;
    uninstall(PATH.get().ok_or("write")?)?;
    translate::clear_cache();
    Ok(())
}
pub fn query<T: serde::de::DeserializeOwned>(
    text: &str,
    library: &Library,
    exact: bool,
) -> Option<T> {
    #[cfg(test)]
    let path = PathBuf::from(std::env::var_os("GLOSSY_TEST_PACK")?);
    #[cfg(not(test))]
    let path = PATH.get()?.clone();
    let (_lock, _raw) = checked(&path).ok()?;
    let mut child = Command::new(&path)
        .creation_flags(0x08000000)
        .env_clear()
        .env("SystemRoot", std::env::var_os("SystemRoot")?)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let input = serde_json::to_vec(&(text, library, exact)).ok()?;
    let mut stdin = child.stdin.take()?;
    let mut stdout = child.stdout.take()?;
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let result = (|| {
            stdin.write_all(&input).ok()?;
            drop(stdin);
            let mut bytes = Vec::new();
            (&mut stdout)
                .take(2 * 1024 * 1024)
                .read_to_end(&mut bytes)
                .ok()?;
            Some(bytes)
        })();
        let _ = tx.send(result);
    });
    let result = rx
        .recv_timeout(std::time::Duration::from_secs(4))
        .ok()
        .flatten();
    let _ = child.kill();
    let _ = child.wait();
    serde_json::from_slice(&result?).ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "requires a private signed Pro pack"]
    fn legacy_pack_survives_update() {
        let source = std::env::var_os("GLOSSY_TEST_PACK").unwrap();
        let dir = std::env::temp_dir().join(format!("glossy-upgrade-{}", std::process::id()));
        let path = dir.join("terminology-5.exe");
        install(Path::new(&source), &path).unwrap();
        preserve(&path).unwrap();
        let bytes = std::fs::read(&path).unwrap();
        std::fs::remove_file(&path).unwrap();
        assert!(workspace_level(&path).unwrap().is_some());
        let restored = checked(&path).unwrap().1;
        assert_eq!(restored, bytes);
        if let Ok(expected) = std::env::var("GLOSSY_TEST_CAPS") {
            assert_eq!(
                capability_count(&restored),
                expected.parse::<usize>().unwrap()
            );
        }
        uninstall(&path).unwrap();
        preserve(&path).unwrap();
        assert_eq!(workspace_level(&path).unwrap(), None);
        std::fs::write(backup(&path), b"invalid").unwrap();
        assert_eq!(workspace_level(&path).unwrap_err(), "signature");
        assert!(!path.exists());
        uninstall(&path).unwrap();
        std::fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn unsigned_files_are_rejected() {
        assert!(!verify(&[]));
        assert!(!verify(&[0; 200]));
    }
    #[test]
    #[ignore = "requires a private signed Pro pack"]
    fn signed_install_rejects_tampering_and_preserves_existing_pack() {
        let source = PathBuf::from(std::env::var_os("GLOSSY_TEST_PACK").unwrap());
        let dir = std::env::temp_dir().join(format!("glossy-pack-{}", std::process::id()));
        let dest = dir.join("installed.exe");
        install(&source, &dest).unwrap();
        let mut bytes = std::fs::read(&dest).unwrap();
        bytes[128] ^= 1;
        let bad = dir.join("invalid.glossypack");
        std::fs::write(&bad, bytes).unwrap();
        assert!(install(&bad, &dest).is_err());
        assert!(checked(&dest).is_ok());
        std::fs::remove_file(bad).unwrap();
        std::fs::remove_file(dest).unwrap();
        std::fs::remove_dir(dir).unwrap();
    }
}
