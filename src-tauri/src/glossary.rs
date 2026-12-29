//! Local terminology libraries. Rules never rewrite the user's original text.
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const MAX_LIBRARIES: usize = 20;
pub const MAX_ENTRIES: usize = 500;
pub const MAX_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Glossary {
    pub enabled: bool,
    pub active_id: String,
    pub libraries: Vec<Library>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Library {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub enabled: Option<bool>,
    pub id: String,
    pub name: String,
    pub source_lang: String,
    pub target_lang: String,
    pub entries: Vec<Entry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub source: String,
    pub target: String,
    pub preserve: bool,
    pub case_sensitive: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchedTerm {
    pub source: String,
    pub target: String,
}

impl Glossary {
    pub fn validate(&self) -> Result<(), String> {
        let invalid = || "glossary_invalid".to_string();
        if self.libraries.len() > MAX_LIBRARIES {
            return Err(invalid());
        }
        let mut ids = HashSet::new();
        for library in &self.libraries {
            if library.id.is_empty()
                || library.id.len() > 80
                || !ids.insert(&library.id)
                || library.name.trim().is_empty()
                || library.name.chars().count() > 60
                || library.entries.len() > MAX_ENTRIES
                || !(library.source_lang == "auto"
                    || crate::translate::languages::ALL.contains(&library.source_lang.as_str()))
                || !crate::translate::languages::ALL.contains(&library.target_lang.as_str())
            {
                return Err(invalid());
            }
            for (index, entry) in library.entries.iter().enumerate() {
                if entry.source.trim().is_empty()
                    || entry.source != entry.source.trim()
                    || entry.source.chars().count() > 120
                    || entry.source.chars().any(char::is_control)
                    || (!entry.preserve && entry.target.trim().is_empty())
                    || entry.target.chars().count() > 240
                    || entry.target.chars().any(char::is_control)
                {
                    return Err(invalid());
                }
                if library.entries[..index].iter().any(|other| {
                    if entry.case_sensitive && other.case_sensitive {
                        entry.source == other.source
                    } else {
                        entry.source.to_lowercase() == other.source.to_lowercase()
                    }
                }) {
                    return Err("glossary_conflict".into());
                }
            }
        }
        if (!self.active_id.is_empty() && !ids.contains(&self.active_id))
            || (self.enabled && self.active_id.is_empty())
        {
            return Err(invalid());
        }
        if serde_json::to_vec(self).map_err(|_| invalid())?.len() > MAX_BYTES {
            return Err(invalid());
        }
        Ok(())
    }

    // Legacy libraries lack a switch. Only the previously active one participates.
    fn active(&self, text: &str, source: &str, target: &str) -> Option<Library> {
        if !self.enabled {
            return None;
        }
        let detected = std::cell::OnceCell::new();
        let mut eligible = self.libraries.iter().filter(|lib| {
            lib.enabled.unwrap_or(lib.id == self.active_id)
                && lib.target_lang == target
                && (lib.source_lang == "auto"
                    || if source == "auto" {
                        detected
                            .get_or_init(|| crate::lang::detect(text))
                            .as_deref()
                            == Some(lib.source_lang.as_str())
                    } else {
                        lib.source_lang == source
                    })
        });
        // Keep the signed pack's single-library protocol and stable tie order.
        let mut combined = eligible.next()?.clone();
        for lib in eligible {
            combined.entries.extend_from_slice(&lib.entries);
        }
        Some(combined)
    }

    pub fn exact(&self, text: &str, source: &str, target: &str) -> Option<String> {
        crate::pro::query(text, &self.active(text, source, target)?, true)
    }
    pub fn matched(&self, text: &str, source: &str, target: &str) -> Vec<MatchedTerm> {
        self.active(text, source, target)
            .and_then(|l| crate::pro::query(text, &l, false))
            .unwrap_or_default()
    }
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Backup {
    format: String,
    version: u32,
    glossary: Glossary,
}

pub fn encode(glossary: Glossary) -> Result<String, String> {
    glossary.validate()?;
    let raw = serde_json::to_string_pretty(&Backup {
        format: "glossy-terminology".into(),
        version: 1,
        glossary,
    })
    .map_err(|_| "glossary_invalid".to_string())?;
    if raw.len() > MAX_BYTES {
        return Err("glossary_invalid".into());
    }
    Ok(raw)
}

pub fn decode(raw: &str) -> Result<Glossary, String> {
    if raw.len() > MAX_BYTES {
        return Err("glossary_invalid".into());
    }
    let backup: Backup = serde_json::from_str(raw.trim_start_matches('\u{feff}'))
        .map_err(|_| "glossary_invalid".to_string())?;
    if backup.format != "glossy-terminology" || backup.version != 1 {
        return Err("glossary_invalid".into());
    }
    backup.glossary.validate()?;
    Ok(backup.glossary)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_selection_and_independent_switches_survive_backup() {
        let mut g: Glossary = serde_json::from_str(r#"{
            "enabled":true,"activeId":"b","libraries":[
            {"id":"a","name":"A","sourceLang":"auto","targetLang":"zh-CN","entries":[{"source":"a","target":"甲","preserve":false,"caseSensitive":false}]},
            {"id":"b","name":"B","sourceLang":"en","targetLang":"zh-CN","entries":[{"source":"b","target":"乙","preserve":false,"caseSensitive":false}]}]}"#).unwrap();
        assert_eq!(g.active("a", "en", "zh-CN").unwrap().entries.len(), 1);
        for lib in &mut g.libraries {
            lib.enabled = Some(true);
        }
        let mut g = decode(&encode(g).unwrap()).unwrap();
        assert_eq!(g.active("a", "en", "zh-CN").unwrap().entries.len(), 2);
        assert_eq!(g.active("a", "fr", "zh-CN").unwrap().entries.len(), 1);
        g.libraries[1].enabled = Some(false);
        assert_eq!(g.active("a", "en", "zh-CN").unwrap().id, "a");
        assert!(g.active("a", "en", "ja").is_none());
    }
}
