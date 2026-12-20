//! Lossless local wordbook backups. Import commits only after a durable write.
use super::{Entry, ENTRIES, MAX_ENTRIES, NEXT_ID};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::io::Read;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter};
use tauri_plugin_dialog::DialogExt;

const MAX_BYTES: usize = 32 * 1024 * 1024;
#[derive(Serialize, Deserialize)]
struct Backup {
    format: String,
    version: u32,
    entries: Vec<Entry>,
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub added: usize,
    pub duplicates: usize,
    pub capacity_skipped: usize,
}

fn encode(entries: Vec<Entry>) -> Result<String, String> {
    serde_json::to_string_pretty(&Backup {
        format: "glossy-wordbook".into(),
        version: 1,
        entries,
    })
    .map_err(|_| "wordbook_write_failed".into())
}

fn decode(raw: &str) -> Result<Vec<Entry>, String> {
    if raw.len() > MAX_BYTES {
        return Err("wordbook_too_large".into());
    }
    let raw = raw.trim_start_matches('\u{feff}').trim();
    let entries: Vec<Entry> = if raw.starts_with('[') {
        serde_json::from_str(raw).map_err(|_| "wordbook_invalid")?
    } else {
        let backup: Backup = serde_json::from_str(raw).map_err(|_| "wordbook_invalid")?;
        if backup.format != "glossy-wordbook" || backup.version != 1 {
            return Err("wordbook_unsupported".into());
        }
        backup.entries
    };
    if entries.iter().any(|entry| {
        let result = &entry.result;
        !matches!(result.kind.as_str(), "word" | "sentence")
            || result.source_text.trim().is_empty()
            || result.translation.trim().is_empty()
            || result.target_lang.trim().is_empty()
    }) {
        return Err("wordbook_invalid".into());
    }
    Ok(entries)
}

fn merge(
    existing: &[Entry],
    incoming: Vec<Entry>,
    mut next: u64,
) -> Result<(Vec<Entry>, Report, u64), String> {
    let mut keys: HashSet<(String, String)> = existing
        .iter()
        .map(|e| (e.result.source_text.clone(), e.result.target_lang.clone()))
        .collect();
    let mut report = Report::default();
    let mut additions = Vec::new();
    for mut entry in incoming {
        let key = (
            entry.result.source_text.clone(),
            entry.result.target_lang.clone(),
        );
        if keys.contains(&key) {
            report.duplicates += 1;
            continue;
        }
        if existing.len() + additions.len() >= MAX_ENTRIES {
            report.capacity_skipped += 1;
            continue;
        }
        keys.insert(key);
        entry.id = next;
        next = next.checked_add(1).ok_or("wordbook_invalid")?;
        additions.push(entry);
        report.added += 1;
    }
    additions.extend_from_slice(existing);
    Ok((additions, report, next))
}

pub fn export(app: &AppHandle) -> Result<Option<String>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Glossy wordbook", &["json"])
        .set_file_name("glossy-wordbook.json")
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|_| "wordbook_write_failed")?;
    // A backup must not replace the application's own storage file.
    if super::path(app)
        .and_then(|p| p.canonicalize().ok())
        .is_some_and(|p| path.canonicalize().ok().as_ref() == Some(&p))
    {
        return Err("wordbook_storage_path".into());
    }
    let entries = ENTRIES.lock().map_err(|_| "wordbook_busy")?.clone();
    let json = encode(entries)?;
    // Every file we export must also be accepted by our importer.
    if json.len() > MAX_BYTES {
        return Err("wordbook_too_large".into());
    }
    super::write_atomic(&path, json.as_bytes()).map_err(|_| "wordbook_write_failed")?;
    Ok(Some(path.display().to_string()))
}

pub fn import(app: &AppHandle) -> Result<Option<Report>, String> {
    let Some(file) = app
        .dialog()
        .file()
        .add_filter("Glossy wordbook", &["json"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|_| "wordbook_read_failed")?;
    let mut raw = String::new();
    std::fs::File::open(path)
        .map_err(|_| "wordbook_read_failed")?
        .take(MAX_BYTES as u64 + 1)
        .read_to_string(&mut raw)
        .map_err(|_| "wordbook_read_failed")?;
    let incoming = decode(&raw)?;
    let mut guard = ENTRIES.lock().map_err(|_| "wordbook_busy")?;
    let next = NEXT_ID.load(Ordering::Relaxed).max(
        guard
            .iter()
            .map(|e| e.id)
            .max()
            .unwrap_or(0)
            .checked_add(1)
            .ok_or("wordbook_invalid")?,
    );
    let (merged, report, next) = merge(&guard, incoming, next)?;
    if report.added > 0 {
        let path = super::path(app).ok_or("wordbook_write_failed")?;
        super::write_entries(&path, &merged).map_err(|_| "wordbook_write_failed")?;
        *guard = merged;
        NEXT_ID.store(next, Ordering::Relaxed);
    }
    drop(guard);
    let _ = app.emit("glossy://vocabulary", ());
    Ok(Some(report))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn entry(text: &str) -> Entry {
        serde_json::from_value(serde_json::json!({"id":999,"at":123,"result":{
            "kind":"word","sourceText":text,"translation":"译文\n第二行","sourceLang":"en","targetLang":"zh-CN",
            "phonetic":"test","meanings":[{"partOfSpeech":"noun","definitions":["例"]}],"example":"sample","provider":"offline"
        }})).unwrap()
    }
    #[test]
    fn lossless_backup_and_legacy_array() {
        let entries = vec![entry("hello")];
        let json = encode(entries.clone()).unwrap();
        let decoded = decode(&(String::from("\u{feff}") + &json)).unwrap();
        assert_eq!(
            serde_json::to_value(decoded).unwrap(),
            serde_json::to_value(&entries).unwrap()
        );
        assert_eq!(
            decode(&serde_json::to_string(&entries).unwrap())
                .unwrap()
                .len(),
            1
        );
    }
    #[test]
    fn merge_keeps_existing_values_regenerates_ids_and_deduplicates() {
        let old = entry("hello");
        let mut duplicate = old.clone();
        duplicate.result.translation = "do not replace".into();
        let mut other_language = entry("hello");
        other_language.result.target_lang = "ja".into();
        let (merged, report, next) = merge(
            &[old],
            vec![duplicate, entry("new"), entry("new"), other_language],
            1000,
        )
        .unwrap();
        assert_eq!((report.added, report.duplicates, next), (2, 2, 1002));
        assert_eq!(merged[0].id, 1000);
        assert_eq!(merged[2].result.translation, "译文\n第二行");
        assert_eq!(merged[0].at, 123);
    }
    #[test]
    fn full_book_is_preserved() {
        let existing: Vec<_> = (0..MAX_ENTRIES)
            .map(|i| entry(&format!("word{i}")))
            .collect();
        let (merged, report, _) = merge(&existing, vec![entry("new")], 5000).unwrap();
        assert_eq!(
            (merged.len(), report.added, report.capacity_skipped),
            (MAX_ENTRIES, 0, 1)
        );
        assert_eq!(merged[0].result.source_text, "word0");
    }
    #[test]
    fn rejects_wrong_formats_and_invalid_entries() {
        for json in [
            "{}",
            "not json",
            "{\"format\":\"glossy-wordbook\",\"version\":2,\"entries\":[]}",
            "[{}]",
        ] {
            assert!(decode(json).is_err());
        }
        assert!(decode(&encode(vec![entry("")]).unwrap()).is_err());
        let (merged, report, _) = merge(&[entry("old")], decode("[]").unwrap(), 1000).unwrap();
        assert_eq!((merged.len(), report.added), (1, 0));
    }

    #[test]
    fn storage_replaces_whole_file_and_failure_keeps_original() {
        let directory = std::env::temp_dir().join(format!(
            "glossy-wordbook-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&directory).unwrap();
        let path = directory.join("book.json");
        super::super::write_entries(&path, &[entry("old")]).unwrap();
        super::super::write_entries(&path, &[entry("new")]).unwrap();
        let saved = std::fs::read_to_string(&path).unwrap();
        assert_eq!(decode(&saved).unwrap()[0].result.source_text, "new");
        // A directory cannot be replaced by the file. No temporary file remains.
        assert!(super::super::write_atomic(&directory, b"invalid").is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), saved);
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_file(path).unwrap();
        std::fs::remove_dir(directory).unwrap();
    }
}
