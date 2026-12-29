//! Translating a whole document, one piece at a time.
//!
//! The popup translates a selection; this is the same translation with a file
//! for a source. The file is split into the pieces a reader would recognize —
//! paragraphs, headings, the text of a subtitle cue — each piece is sent to the
//! translator in turn, and the answers are put back in the order they were
//! asked for. Everything that must not be translated (a fenced code block, the
//! number and the timing of a cue, the markers that carry the structure) is
//! copied through untouched.
//!
//! A piece never crosses [`MAX_SEGMENT_CHARS`]: longer text is cut after the
//! last sentence end that fits, so no request is refused for its size and no
//! cut lands in the middle of a sentence when it can be avoided. The page may
//! ask for a shorter piece than that, and may ask for the pieces that hold no
//! letters to be left as they are.

use sha2::{Digest, Sha256};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

use crate::platform;
use crate::settings::Service;
use crate::state::AppState;
use crate::translate::{self, Languages};

/// Event the settings window follows while a document is translated.
const EVENT: &str = "glossy://document";

/// Longest piece sent in one request: under the 1800 the popup allows and the
/// 2000 the relay accepts, so a piece is always inside both. The Document page
/// can ask for a shorter one, down to [`MIN_SEGMENT_CHARS`].
const MAX_SEGMENT_CHARS: usize = 1500;

/// Shortest limit the page may ask for. Below this a request would carry a
/// sentence or two, which costs a round trip for every line of the file.
const MIN_SEGMENT_CHARS: usize = 200;

/// Longest document translated at all, in characters. A book would spend the
/// whole allowance of the day in one press, so it is refused with the size
/// instead.
const MAX_DOCUMENT_CHARS: usize = 60_000;

/// How much of the finished translation the settings window is shown. The whole
/// text stays in the backend until it is saved.
const MAX_PREVIEW_CHARS: usize = 600;

const MAX_FILE_BYTES: usize = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES: usize = 1024 * 1024;
static BUSY: AtomicBool = AtomicBool::new(false);
static RESUME: Mutex<Option<Resume>> = Mutex::new(None);

struct Activity;
impl Activity {
    fn begin() -> Result<Self, String> {
        BUSY.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .map(|_| Self)
            .map_err(|_| "document.busy".into())
    }
}
impl Drop for Activity {
    fn drop(&mut self) {
        BUSY.store(false, Ordering::SeqCst);
    }
}

fn granted(window: &WebviewWindow) -> bool {
    window.label() == crate::MAIN_LABEL && crate::pro::has_documents()
}
fn gate(window: &WebviewWindow) -> Result<(), String> {
    if granted(window) {
        Ok(())
    } else {
        Err("document.locked".into())
    }
}
// The Pro entitlement exposes the local preview only until Baidu is connected.
#[tauri::command]
pub fn document_available(window: WebviewWindow) -> bool {
    granted(&window)
}

fn document_translation_ready() -> bool {
    false
}

struct Resume {
    key: [u8; 32],
    next: usize,
    done: usize,
    output: String,
}

/// A piece of the file: copied through, or asked for a translation.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Part {
    Keep(String),
    Translate(String),
}

/// What a file is, which decides how it is split.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Format {
    Text,
    Markdown,
    Subtitle,
    Pdf,
    Word,
}

impl Format {
    /// The format of a file name, or `None` for one Glossy does not open.
    fn of(name: &str) -> Option<Self> {
        let extension = Path::new(name).extension()?.to_str()?.to_ascii_lowercase();
        match extension.as_str() {
            "txt" | "text" => Some(Self::Text),
            "md" | "markdown" => Some(Self::Markdown),
            "srt" => Some(Self::Subtitle),
            "pdf" => Some(Self::Pdf),
            "docx" => Some(Self::Word),
            _ => None,
        }
    }

    /// The short name the settings window shows.
    fn id(self) -> &'static str {
        match self {
            Self::Text => "txt",
            Self::Markdown => "md",
            Self::Subtitle => "srt",
            Self::Pdf => "pdf",
            Self::Word => "docx",
        }
    }

    /// The extension the translation of a file is written with. A PDF comes
    /// out as plain text; everything else keeps the extension it came in with.
    fn output(self) -> &'static str {
        match self {
            Self::Text => "txt",
            Self::Markdown => "md",
            Self::Subtitle => "srt",
            Self::Pdf => "txt",
            Self::Word => "docx",
        }
    }

    fn split(self, text: &str, splitting: Splitting) -> Vec<Part> {
        match self {
            Self::Text => paragraphs(text, splitting),
            // The text of a PDF arrives as the lines the pages were printed
            // with, so the wrapped lines are joined back into paragraphs first.
            Self::Pdf => paragraphs(&crate::text::normalize(text), splitting),
            Self::Markdown => markdown(text, splitting),
            Self::Subtitle => subtitles(text, splitting),
            // A word document is not text: its pieces come from the runs of its
            // paragraphs, in `open_word`.
            Self::Word => Vec::new(),
        }
    }
}

/// A file that has been read and split, waiting to be translated.
#[derive(Clone)]
struct Plan {
    name: String,
    /// The extension the translation is written with.
    extension: String,
    bom: bool,
    parts: Vec<Part>,
    /// A Word document is written back into a copy of itself rather than into
    /// text, so the package and the paragraph each piece came from are kept
    /// with the plan.
    word: Option<Arc<Word>>,
}

/// Where a piece of a Word document came from, so the translation of it can be
/// written back into the paragraph it belongs to.
#[cfg_attr(not(test), allow(dead_code))] // DOCX stays in the parser until its Pro release.
struct Word {
    #[allow(dead_code)] // Retained for the DOCX export path planned for 5.5.
    document: crate::docx::Document,
    /// The paragraph of the document each piece of the plan belongs to, in the
    /// order the pieces are asked for.
    paragraphs: Vec<usize>,
}

impl Plan {
    /// How many pieces need a translation, which is how many requests it takes.
    fn segments(&self) -> usize {
        self.parts
            .iter()
            .filter(|part| matches!(part, Part::Translate(_)))
            .count()
    }

    /// The characters that will be sent, which is what the allowance is spent
    /// on: the parts that are copied through cost nothing.
    fn chars(&self) -> usize {
        self.parts
            .iter()
            .map(|part| match part {
                Part::Translate(text) => text.chars().count(),
                Part::Keep(_) => 0,
            })
            .sum()
    }
}

/// A finished translation, kept for the Save button.
struct Finished {
    name: String,
    /// The extension the file is written with, which is the one the source came
    /// in with, except for a PDF, whose translation is text.
    extension: String,
    bom: bool,
    text: String,
    /// The language it was translated into, which is part of the file name.
    target: String,
}

/// The file the page opened, and the translation of it once it is done.
static PLAN: Mutex<Option<Plan>> = Mutex::new(None);
static FINISHED: Mutex<Option<Finished>> = Mutex::new(None);
/// Set by Cancel, read between two pieces.
static STOPPED: AtomicBool = AtomicBool::new(false);
/// How a file is split: the limit the page chose for one request, and whether
/// the pieces that hold no letters are left alone.
///
/// A file is split once, while it is opened, so the choices travel with the
/// call rather than sitting in a global: two files opened at the same time would
/// otherwise overwrite each other's, and one of them would be split by the
/// other's limit.
#[derive(Clone, Copy)]
struct Splitting {
    /// The longest piece one request may hold.
    limit: usize,
    /// Whether a piece that holds no letters is copied through instead.
    skip_plain: bool,
}

impl Splitting {
    /// The choices the page sent, brought inside the range the backend takes.
    fn asked(segment_chars: Option<usize>, skip_plain_parts: Option<bool>) -> Self {
        Self {
            limit: segment_chars
                .unwrap_or(MAX_SEGMENT_CHARS)
                .clamp(MIN_SEGMENT_CHARS, MAX_SEGMENT_CHARS),
            skip_plain: skip_plain_parts.unwrap_or(true),
        }
    }
}

/// What the page is told about a file it has just picked.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    pub name: String,
    /// `txt`, `md` or `srt`.
    pub format: String,
    /// Characters that will be sent to the translator.
    pub chars: usize,
    /// Nonempty lines for the local preview, pieces for the legacy parser.
    pub segments: usize,
    /// The beginning of what will be translated, so a file read in the wrong
    /// encoding is visible before the allowance is spent on it.
    pub sample: String,
}

/// What the settings window is told while a document is translated.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "state")]
enum Progress {
    /// `done` of `total` pieces are translated.
    #[serde(rename = "progress")]
    Underway { done: usize, total: usize },
    #[serde(rename = "done")]
    Done {
        done: usize,
        total: usize,
        preview: String,
    },
    #[serde(rename = "failed")]
    Failed {
        message: String,
        done: usize,
        total: usize,
    },
    #[serde(rename = "cancelled")]
    Cancelled { done: usize, total: usize },
}

/// Opens a supported file for local preview.
#[tauri::command]
pub async fn document_open(
    window: WebviewWindow,
    name: String,
    data: String,
) -> Result<Info, String> {
    gate(&window)?;
    let guard = Activity::begin()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        local_preview(name, data)
    })
    .await
    .map_err(|_| "document.unreadable".to_string())?
}

// Only return preview data. No pending translation, upload or export task.
fn local_preview(name: String, data: String) -> Result<Info, String> {
    if data.len() > MAX_FILE_BYTES.div_ceil(3) * 4 {
        return Err("document.size54".into());
    }
    let bytes = STANDARD.decode(&data).map_err(|_| "document.unreadable")?;
    if bytes.len() > MAX_FILE_BYTES {
        return Err("document.size54".into());
    }
    let format = Format::of(&name).ok_or("document.format54")?;
    let text = match format {
        Format::Word => crate::docx::Document::parse(bytes)
            .and_then(|doc| doc.paragraphs())
            .map_err(|_| "document.unreadable")?
            .join("\n"),
        Format::Pdf => {
            pdf_extract::extract_text_from_mem(&bytes).map_err(|_| "document.unreadable")?
        }
        Format::Text | Format::Markdown => decode(&bytes).map_err(|_| "document.unreadable")?.0,
        Format::Subtitle => return Err("document.format54".into()),
    };
    if text.trim().is_empty() {
        return Err(if format == Format::Pdf {
            "document.scan"
        } else {
            "document.unreadable"
        }
        .into());
    }
    Ok(Info {
        name,
        format: format.id().into(),
        chars: text.chars().count(),
        segments: text.lines().filter(|line| !line.trim().is_empty()).count(),
        sample: preview_of(&text),
    })
}

/// Reads the file the page picked and splits it, ready to be translated.
///
/// The piece limit and the skip of the parts that hold no letters belong to the
/// page: a file is split once, here, so they are read on the way in.
///
/// The bytes arrive as base64 rather than as text: a `.txt` or an `.srt`
/// written by an older Windows is often in the system code page, and only the
/// bytes let that be noticed and read properly. A `.pdf` and a `.docx` are not
/// text at all, so they are read into the paragraphs they hold instead.
///
/// The plan comes back with the summary instead of being read out of [`PLAN`]:
/// the file the app has open is one, and a caller that wants the plan of the
/// file it has just opened must not have to race another that is opening one.
#[cfg_attr(not(test), allow(dead_code))] // Baseline parser also covers the 5.5 formats.
fn open(
    name: String,
    data: String,
    segment_chars: Option<usize>,
    skip_plain_parts: Option<bool>,
) -> Result<(Info, Plan), String> {
    let bytes = STANDARD
        .decode(data.trim())
        .map_err(|error| format!("the file could not be read: {error}"))?;
    let format = Format::of(&name).ok_or_else(|| {
        format!(
            "Glossy translates text, Markdown, subtitle, PDF and Word (.docx) files; `{name}` \
             is none of those. An older Word file (.doc) has to be saved as .docx first."
        )
    })?;
    let splitting = Splitting::asked(segment_chars, skip_plain_parts);
    let plan = match format {
        Format::Word => open_word(name, &bytes, splitting)?,
        // A PDF is read into text: what is translated is the text of it, not
        // the pages, and the answer is written as a text file.
        Format::Pdf => Plan {
            name,
            extension: format.output().to_string(),
            bom: false,
            parts: format.split(&pdf_text(&bytes)?, splitting),
            word: None,
        },
        format => {
            let (text, bom) = decode(&bytes)?;
            Plan {
                name,
                extension: format.output().to_string(),
                bom,
                parts: format.split(&text, splitting),
                word: None,
            }
        }
    };
    if plan.segments() == 0 {
        return Err("There is no text to translate in this file.".to_string());
    }
    let chars = plan.chars();
    if chars > MAX_DOCUMENT_CHARS {
        return Err(format!(
            "This document holds {chars} characters to translate; Glossy takes at most \
             {MAX_DOCUMENT_CHARS} at a time."
        ));
    }
    let info = Info {
        name: plan.name.clone(),
        format: format.id().to_string(),
        chars,
        segments: plan.segments(),
        sample: sample_of(&plan),
    };
    Ok((info, plan))
}

/// Runs one explicit provider at a time. Completed segments are retained for retry.
#[tauri::command]
pub async fn document_start(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, Arc<AppState>>,
    service: Service,
    source: Option<String>,
    target: String,
) -> Result<(), String> {
    gate(&window)?;
    let _guard = Activity::begin()?;
    let plan = PLAN
        .lock()
        .map_err(|_| "document.busy")?
        .clone()
        .ok_or("No document is open.")?;
    if plan.word.is_some() {
        return Err("document.format54".into());
    }
    let mut settings = state.settings();
    if !document_translation_ready() {
        return Err("document.provider54".into());
    }
    if !translate::languages::ALL.contains(&target.as_str())
        || !translate::languages::serves(service, &target)
        || source
            .as_ref()
            .is_some_and(|lang| lang != "auto" && !translate::languages::serves(service, lang))
    {
        return Err("document.language54".into());
    }
    settings.set_service(service);
    settings.fallback_enabled = false;
    settings.sentence_pairs = false;
    let key: [u8; 32] = Sha256::digest(
        serde_json::to_vec(&(&settings, &source, &target)).map_err(|_| "document.busy")?,
    )
    .into();
    let languages = Languages {
        source,
        target: Some(target.clone()),
    };
    let mut resume = RESUME
        .lock()
        .map_err(|_| "document.busy")?
        .take()
        .filter(|r| r.key == key)
        .unwrap_or(Resume {
            key,
            next: 0,
            done: 0,
            output: String::new(),
        });
    *FINISHED.lock().map_err(|_| "document.busy")? = None;
    let total = plan.segments();
    STOPPED.store(false, Ordering::SeqCst);
    emit(
        &app,
        Progress::Underway {
            done: resume.done,
            total,
        },
    );

    while let Some(part) = plan.parts.get(resume.next) {
        if STOPPED.load(Ordering::SeqCst) {
            emit(
                &app,
                Progress::Cancelled {
                    done: resume.done,
                    total,
                },
            );
            *RESUME.lock().map_err(|_| "document.busy")? = Some(resume);
            return Ok(());
        }
        match part {
            Part::Keep(text) => resume.output.push_str(text),
            Part::Translate(segment) => {
                let (prefix, content, suffix) = whitespace_edges(segment);
                let answer = translate::translate(content, &settings, &languages).await;
                match answer {
                    Ok(result) if !result.translation.trim().is_empty() => {
                        resume.output.push_str(prefix);
                        resume.output.push_str(result.translation.trim());
                        resume.output.push_str(suffix);
                    }
                    rejected => {
                        let message = rejected.err().unwrap_or_else(|| "document.empty54".into());
                        emit(
                            &app,
                            Progress::Failed {
                                message,
                                done: resume.done,
                                total,
                            },
                        );
                        *RESUME.lock().map_err(|_| "document.busy")? = Some(resume);
                        return Ok(());
                    }
                }
                resume.done += 1;
                emit(
                    &app,
                    Progress::Underway {
                        done: resume.done,
                        total,
                    },
                );
            }
        }
        if resume.output.len() > MAX_OUTPUT_BYTES {
            return Err("document.size54".into());
        }
        resume.next += 1;
    }
    let preview = preview_of(&resume.output);
    *FINISHED.lock().map_err(|_| "document.busy")? = Some(Finished {
        name: plan.name,
        extension: plan.extension,
        bom: plan.bom,
        text: resume.output,
        target,
    });
    emit(
        &app,
        Progress::Done {
            done: resume.done,
            total,
            preview,
        },
    );
    Ok(())
}

fn whitespace_edges(text: &str) -> (&str, &str, &str) {
    let trimmed = text.trim_start();
    let start = text.len() - trimmed.len();
    let content = trimmed.trim_end();
    (&text[..start], content, &trimmed[content.len()..])
}

#[tauri::command]
pub fn document_cancel(window: WebviewWindow) -> Result<(), String> {
    if window.label() != crate::MAIN_LABEL {
        return Err("document.locked".into());
    }
    STOPPED.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn document_save(
    app: AppHandle,
    window: WebviewWindow,
    directory: Option<String>,
) -> Result<String, String> {
    gate(&window)?;
    let _guard = Activity::begin()?;
    let finished = FINISHED.lock().map_err(|_| "document.busy")?;
    let finished = finished
        .as_ref()
        .ok_or("There is no finished translation to save.")?;
    let directory = save_directory(&app, directory)?;
    let name = output_name(&finished.name, &finished.target, &finished.extension);
    let mut bytes = Vec::new();
    if finished.bom {
        bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    }
    bytes.extend_from_slice(finished.text.as_bytes());
    save_new(&directory, &name, &bytes).map(|path| path.display().to_string())
}

fn save_new(directory: &Path, name: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    let stem = Path::new(name)
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or("document.storage54")?;
    let extension = Path::new(name)
        .extension()
        .and_then(|s| s.to_str())
        .ok_or("document.storage54")?;
    for index in 0..1000 {
        let path = if index == 0 {
            directory.join(name)
        } else {
            directory.join(format!("{stem} ({index}).{extension}"))
        };
        let mut file = match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("document.storage54".into()),
        };
        if file
            .write_all(bytes)
            .and_then(|()| file.sync_all())
            .is_err()
        {
            drop(file);
            let _ = std::fs::remove_file(&path);
            return Err("document.storage54".into());
        }
        return Ok(path);
    }
    Err("document.storage54".into())
}

/// Tells the settings window what happened. The window is the one that started
/// the translation, so a window that is gone simply receives nothing.
fn emit(app: &AppHandle, progress: Progress) {
    if let Some(window) = app.get_webview_window(crate::MAIN_LABEL) {
        let _ = window.emit(EVENT, progress);
    }
}

/// The folder a translation is written into: the one the page chose, or the
/// Desktop, which is where a file that was asked for usually belongs.
fn save_directory(app: &AppHandle, chosen: Option<String>) -> Result<PathBuf, String> {
    let chosen = chosen
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    if let Some(chosen) = chosen {
        let path = PathBuf::from(&chosen);
        if path.is_dir() {
            return Ok(path);
        }
        return Err(format!(
            "`{chosen}` is not a folder Glossy can save into; pick another one."
        ));
    }
    app.path()
        .desktop_dir()
        .or_else(|_| app.path().document_dir())
        .map_err(|error| {
            format!("neither the Desktop nor the Documents folder is available: {error}")
        })
}

/// Asks Windows for the folder translations should be saved into. The picker is
/// the one every program uses, so it looks like any other Save As.
#[tauri::command]
pub async fn document_pick_directory(app: AppHandle, window: WebviewWindow) -> Option<String> {
    if !granted(&window) {
        return None;
    }
    use tauri_plugin_dialog::DialogExt;
    app.dialog()
        .file()
        .blocking_pick_folder()
        .map(|path| path.to_string())
}

/// The name of the file to write: the one it came from, the language it was
/// translated into, and the extension the translation is written with.
fn output_name(name: &str, target: &str, extension: &str) -> String {
    let path = Path::new(name);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("document");
    let language = target.trim();
    let language = if language.is_empty() {
        "translated"
    } else {
        language
    };
    format!("{stem}.{language}.{extension}")
}

/// The text of a PDF, as far as it can be taken out of the pages without a
/// layout engine: the words in the order they are printed, with the lines a
/// paragraph was wrapped over joined back together.
fn pdf_text(bytes: &[u8]) -> Result<String, String> {
    let printed = pdf_extract::extract_text_from_mem(bytes)
        .map_err(|error| format!("this PDF could not be read: {error}"))?;
    let text = crate::text::normalize(&printed);
    // A page of a scanned document holds a picture of the words, not the words,
    // and the allowance of the day would be spent on finding that out.
    if !text.chars().any(char::is_alphabetic) {
        return Err(
            "There is no text in this PDF to translate: it holds pictures of the \
                    words, as a scan does. Take a screenshot of the page instead."
                .to_string(),
        );
    }
    Ok(text)
}

/// Reads a Word package and lays out the paragraphs that need a translation.
///
/// A paragraph is one piece, cut further when it is longer than one request may
/// be, and every piece remembers the paragraph it came from so the translation
/// of it can be written back where the source was.
fn open_word(name: String, bytes: &[u8], splitting: Splitting) -> Result<Plan, String> {
    let document = crate::docx::Document::parse(bytes.to_vec())
        .map_err(|error| format!("`{name}` could not be read: {error}"))?;
    let paragraphs = document
        .paragraphs()
        .map_err(|error| format!("`{name}` could not be read: {error}"))?;
    let mut parts = Vec::new();
    let mut indices = Vec::new();
    for (index, paragraph) in paragraphs.iter().enumerate() {
        if splitting.skip_plain && !worth_translating(paragraph) {
            continue;
        }
        let pieces = chunk(paragraph, splitting);
        indices.extend(std::iter::repeat(index).take(pieces.len()));
        parts.extend(pieces);
    }
    Ok(Plan {
        name,
        extension: Format::Word.output().to_string(),
        bom: false,
        parts,
        word: Some(Arc::new(Word {
            document,
            paragraphs: indices,
        })),
    })
}

/// Whether a paragraph is worth a request. One that holds only digits or
/// punctuation would come back unchanged, and the allowance of the day would
/// still be spent on it.
fn worth_translating(text: &str) -> bool {
    text.chars().any(char::is_alphabetic)
}

/// Decodes the bytes of a text file, and reports whether it carried a byte
/// order mark.
fn decode(bytes: &[u8]) -> Result<(String, bool), String> {
    if let Some(rest) = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8(rest.to_vec())
            .map(|text| (text, true))
            .map_err(|_| "This file is not text Glossy can read.".to_string());
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        return Ok((utf16(rest, true), true));
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFE, 0xFF]) {
        return Ok((utf16(rest, false), true));
    }
    match std::str::from_utf8(bytes) {
        Ok(text) => Ok((text.to_string(), false)),
        // Not UTF-8, so it is in the code page this copy of Windows uses:
        // asking the system to read it is what keeps an older file usable.
        Err(_) => platform::encoding::from_system_code_page(bytes)
            .map(|text| (text, false))
            .ok_or_else(|| "This file is not text Glossy can read.".to_string()),
    }
}

/// Decodes UTF-16 without the mark that announced it.
fn utf16(bytes: &[u8], little_endian: bool) -> String {
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|pair| {
            if little_endian {
                u16::from_le_bytes([pair[0], pair[1]])
            } else {
                u16::from_be_bytes([pair[0], pair[1]])
            }
        })
        .collect();
    String::from_utf16_lossy(&units)
}

/// The lines of `text`, each keeping the line ending that follows it, so the
/// pieces of the file can be put back together exactly as they came.
fn lines(text: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut start = 0;
    for (index, ch) in text.char_indices() {
        if ch == '\n' {
            out.push(&text[start..index + 1]);
            start = index + 1;
        }
    }
    if start < text.len() {
        out.push(&text[start..]);
    }
    out
}

/// The line without the ending that follows it.
fn body(line: &str) -> &str {
    line.trim_end_matches(['\n', '\r'])
}

fn is_blank(line: &str) -> bool {
    body(line).trim().is_empty()
}

/// A word or two of what will be translated, for the page to show.
fn sample_of(plan: &Plan) -> String {
    let text = plan
        .parts
        .iter()
        .find_map(|part| match part {
            Part::Translate(text) => Some(text.as_str()),
            Part::Keep(_) => None,
        })
        .unwrap_or("");
    let sample: String = text
        .chars()
        .take(160)
        .map(|ch| if ch.is_whitespace() { ' ' } else { ch })
        .collect();
    sample.trim().to_string()
}

/// The beginning of the translation, which is what the window shows.
fn preview_of(text: &str) -> String {
    let mut preview: String = text.chars().take(MAX_PREVIEW_CHARS).collect();
    if preview.chars().count() < text.chars().count() {
        preview.push('…');
    }
    preview
}

/// Ends the piece that is being collected, if there is one.
///
/// A piece that holds no letters is copied through instead of being sent when
/// the page asked for that: the answer would be the same text, and the
/// allowance of the day would still be spent on it.
fn flush(parts: &mut Vec<Part>, piece: &mut String, splitting: Splitting) {
    if piece.is_empty() {
        return;
    }
    if splitting.skip_plain && !worth_translating(piece) {
        parts.push(Part::Keep(piece.clone()));
    } else {
        parts.append(&mut chunk(piece, splitting));
    }
    piece.clear();
}

/// Splits a plain text file: a paragraph — a run of lines with no blank line
/// between them — is one piece, and the blank lines keep the shape of the file.
fn paragraphs(text: &str, splitting: Splitting) -> Vec<Part> {
    let mut parts = Vec::new();
    let mut piece = String::new();
    for line in lines(text) {
        if is_blank(line) {
            flush(&mut parts, &mut piece, splitting);
            parts.push(Part::Keep(line.to_string()));
        } else {
            piece.push_str(line);
        }
    }
    flush(&mut parts, &mut piece, splitting);
    parts
}

/// Splits a Markdown file. Fenced code, the front matter and the markers that
/// carry the structure are copied through; the text of a heading, a list item,
/// a quote or a paragraph is translated.
fn markdown(text: &str, splitting: Splitting) -> Vec<Part> {
    let mut parts = Vec::new();
    let mut piece = String::new();
    let mut fence: Option<&str> = None;
    let mut in_front_matter = text.starts_with("---\n") || text.starts_with("---\r\n");
    // The opening `---` is the first line, so only a later one ends the block.
    let mut front_matter_opener = in_front_matter;
    for line in lines(text) {
        let content = body(line);
        if let Some(marker) = fence {
            parts.push(Part::Keep(line.to_string()));
            if content.trim_start().starts_with(marker) {
                fence = None;
            }
            continue;
        }
        if in_front_matter {
            parts.push(Part::Keep(line.to_string()));
            if front_matter_opener {
                front_matter_opener = false;
            } else if content.trim_end() == "---" {
                in_front_matter = false;
            }
            continue;
        }
        if let Some(marker) = code_fence(content) {
            flush(&mut parts, &mut piece, splitting);
            parts.push(Part::Keep(line.to_string()));
            fence = Some(marker);
            continue;
        }
        if is_blank(line) || is_thematic_break(content) {
            flush(&mut parts, &mut piece, splitting);
            parts.push(Part::Keep(line.to_string()));
            continue;
        }
        let (marker, rest) = marker_of(content);
        if marker.is_empty() {
            piece.push_str(line);
            continue;
        }
        flush(&mut parts, &mut piece, splitting);
        parts.push(Part::Keep(marker.to_string()));
        parts.append(&mut chunk(rest, splitting));
        // The line ending that followed the text, so the file keeps its shape.
        if line.len() > content.len() {
            parts.push(Part::Keep(line[content.len()..].to_string()));
        }
    }
    flush(&mut parts, &mut piece, splitting);
    parts
}

/// Keep syntax whose translation might change the destination or structure.
/// Tables, raw HTML lines and reference links are passed through as a unit.
#[cfg(test)]
fn safe_markdown(text: &str, splitting: Splitting) -> Vec<Part> {
    let mut parts = Vec::new();
    let mut fence: Option<(char, usize)> = None;
    let mut front_matter = text.starts_with("---\n") || text.starts_with("---\r\n");
    for (index, line) in lines(text).into_iter().enumerate() {
        let content = body(line);
        let trimmed = content.trim_start();
        let marker = trimmed.chars().next().filter(|c| matches!(c, '\x60' | '~'));
        let fence_width = marker.map_or(0, |m| trimmed.chars().take_while(|c| *c == m).count());
        if let Some((open, width)) = fence {
            parts.push(Part::Keep(line.to_string()));
            if marker == Some(open)
                && fence_width >= width
                && trimmed[fence_width..].trim().is_empty()
            {
                fence = None;
            }
        } else if front_matter {
            parts.push(Part::Keep(line.to_string()));
            if index > 0 && matches!(trimmed.trim_end(), "---" | "...") {
                front_matter = false;
            }
        } else if fence_width >= 3 {
            fence = marker.map(|m| (m, fence_width));
            parts.push(Part::Keep(line.to_string()));
        } else if is_blank(line)
            || is_thematic_break(content)
            || content.starts_with("    ")
            || content.starts_with('\t')
            || trimmed.starts_with('<')
            || content.contains('|')
            || (trimmed.starts_with('[') && trimmed.contains("]:"))
        {
            parts.push(Part::Keep(line.to_string()));
        } else {
            let padding = content.len() - trimmed.len();
            let (marker, prose) = marker_of(trimmed);
            if padding != 0 {
                parts.push(Part::Keep(content[..padding].into()));
            }
            if !marker.is_empty() {
                parts.push(Part::Keep(marker.into()));
            }
            protect_inline(prose, splitting, &mut parts);
            if line.len() > content.len() {
                parts.push(Part::Keep(line[content.len()..].into()));
            }
        }
    }
    parts
}

#[cfg(test)]
fn protect_inline(text: &str, splitting: Splitting, parts: &mut Vec<Part>) {
    let mut start = 0;
    let mut at = 0;
    while at < text.len() {
        let tail = &text[at..];
        let ch = tail.chars().next().expect("nonempty tail");
        let keep = if tail.starts_with("https://") || tail.starts_with("http://") {
            tail.find(char::is_whitespace).unwrap_or(tail.len())
        } else if ch == '\x60' {
            let run = tail.bytes().take_while(|&b| b == b'\x60').count();
            tail[run..]
                .find(&tail[..run])
                .map_or(tail.len(), |end| end + run * 2)
        } else if ch == '[' || tail.starts_with("![") {
            tail.find(']').map_or(0, |end| {
                let after = &tail[end + 1..];
                if let Some(link) = after.strip_prefix('(') {
                    // A destination may contain balanced parentheses.
                    let mut depth = 1;
                    for (offset, character) in link.char_indices() {
                        match character {
                            '(' => depth += 1,
                            ')' => depth -= 1,
                            _ => (),
                        }
                        if depth == 0 {
                            return end + 3 + offset;
                        }
                    }
                    tail.len()
                } else if after.starts_with('[') {
                    after
                        .find(']')
                        .map_or(tail.len(), |offset| end + 2 + offset)
                } else {
                    end + 1
                }
            })
        } else if ch == '\\' {
            ch.len_utf8() + tail[1..].chars().next().map_or(0, char::len_utf8)
        } else if matches!(ch, '*' | '_' | '~' | '#') {
            tail.chars().take_while(|c| *c == ch).count()
        } else if ch == '<' {
            tail.find('>').map_or(0, |end| end + 1)
        } else {
            0
        };
        if keep == 0 {
            at += ch.len_utf8();
            continue;
        }
        parts.extend(chunk(&text[start..at], splitting));
        parts.push(Part::Keep(tail[..keep].into()));
        at += keep;
        start = at;
    }
    parts.extend(chunk(&text[start..], splitting));
}

#[cfg(test)]
#[test]
fn protected_markdown_preserves_urls_code_and_file_structure() {
    let original = "---\r\nlang: en\r\n---\r\n# Heading\r\n- Read [docs](https://example.org/a(b)) and \x60x()\x60\r\n\x60\x60\x60\x60rust\r\n\x60\x60\x60\r\nrestore();\r\n\x60\x60\x60\x60\r\n";
    let parts = safe_markdown(original, Splitting::asked(None, Some(true)));
    let rebuilt: String = parts
        .iter()
        .map(|p| match p {
            Part::Keep(text) | Part::Translate(text) => text.as_str(),
        })
        .collect();
    assert_eq!(rebuilt, original);
    let sent: String = parts
        .iter()
        .filter_map(|p| match p {
            Part::Keep(_) => None,
            Part::Translate(text) => Some(text.as_str()),
        })
        .collect();
    assert!(sent.contains("Heading"));
    assert!(sent.contains("Read"));
    for protected in ["https://example.org", "x()", "restore();", "lang: en"] {
        assert!(!sent.contains(protected));
    }
}

#[cfg(test)]
#[test]
fn document_export_never_overwrites_an_existing_file() {
    let dir = std::env::temp_dir().join(format!("glossy-document-save-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    let first = save_new(&dir, "notes.zh-CN.md", b"original").unwrap();
    let second = save_new(&dir, "notes.zh-CN.md", b"second").unwrap();
    assert_ne!(first, second);
    assert_eq!(std::fs::read(&first).unwrap(), b"original");
    assert_eq!(std::fs::read(&second).unwrap(), b"second");
    std::fs::remove_file(first).unwrap();
    std::fs::remove_file(second).unwrap();
    std::fs::remove_dir(dir).unwrap();
}

/// The fence a line opens a code block with, if it opens one.
fn code_fence(line: &str) -> Option<&'static str> {
    let trimmed = line.trim_start();
    if trimmed.starts_with("```") {
        Some("```")
    } else if trimmed.starts_with("~~~") {
        Some("~~~")
    } else {
        None
    }
}

/// Whether a line is a rule rather than text, such as `---` or `***`.
fn is_thematic_break(line: &str) -> bool {
    let trimmed: Vec<char> = line.chars().filter(|ch| !ch.is_whitespace()).collect();
    let Some(marker) = trimmed.first().copied() else {
        return false;
    };
    trimmed.len() >= 3
        && matches!(marker, '-' | '*' | '_')
        && trimmed.iter().all(|ch| *ch == marker)
}

/// The Markdown marker a line starts with, and the text after it. An empty
/// marker means the line is ordinary text, which is translated as it stands.
fn marker_of(line: &str) -> (&str, &str) {
    let bytes = line.as_bytes();
    match bytes.first() {
        Some(&ch @ (b'#' | b'>' | b'-' | b'*' | b'+')) => {
            let mut index = 0;
            while index < bytes.len() && bytes[index] == ch {
                index += 1;
            }
            // A run of the same character is a rule or the start of an
            // emphasised word rather than a marker, except for the quote and the
            // heading, which may nest.
            if index > 1 && ch != b'>' && ch != b'#' {
                return ("", line);
            }
            if ch == b'#' && index > 6 {
                return ("", line);
            }
            if index == bytes.len() {
                return ("", line);
            }
            if bytes[index] == b' ' {
                index += 1;
            } else {
                return ("", line);
            }
            (&line[..index], &line[index..])
        }
        Some(ch) if ch.is_ascii_digit() => {
            let mut index = 0;
            while index < bytes.len() && bytes[index].is_ascii_digit() {
                index += 1;
            }
            if matches!(bytes.get(index), Some(b'.') | Some(b')'))
                && bytes.get(index + 1) == Some(&b' ')
            {
                return (&line[..index + 2], &line[index + 2..]);
            }
            ("", line)
        }
        // The first cell of a table row: the pipes that separate the cells stay
        // inside the text, so the table keeps its shape.
        Some(b'|') if bytes.get(1) == Some(&b' ') => ("| ", &line[2..]),
        Some(b'|') => ("|", &line[1..]),
        _ => ("", line),
    }
}

/// Splits an `.srt` file: the number and the timing line of a cue are copied
/// through, and the lines of its text are translated as one piece.
fn subtitles(text: &str, splitting: Splitting) -> Vec<Part> {
    let all = lines(text);
    let mut parts = Vec::new();
    let mut index = 0;
    while index < all.len() {
        if !is_blank(all[index]) && starts_cue(&all, index) {
            parts.push(Part::Keep(all[index].to_string()));
            parts.push(Part::Keep(all[index + 1].to_string()));
            index += 2;
            let mut cue = String::new();
            while index < all.len() && !is_blank(all[index]) && !starts_cue(&all, index) {
                cue.push_str(all[index]);
                index += 1;
            }
            if splitting.skip_plain && !worth_translating(&cue) {
                parts.push(Part::Keep(cue));
            } else {
                parts.append(&mut chunk(&cue, splitting));
            }
            continue;
        }
        parts.push(Part::Keep(all[index].to_string()));
        index += 1;
    }
    parts
}

/// Whether line `index` is the number of a cue and the line after it holds the
/// timings, which is what marks the start of a subtitle.
fn starts_cue(all: &[&str], index: usize) -> bool {
    let Some(timing) = all.get(index + 1) else {
        return false;
    };
    let number = body(all[index]).trim();
    !number.is_empty()
        && number.chars().all(|ch| ch.is_ascii_digit())
        && body(timing).contains("-->")
}

/// Splits a piece into the parts that fit in one request.
fn chunk(text: &str, splitting: Splitting) -> Vec<Part> {
    let limit = splitting.limit;
    let mut parts = Vec::new();
    let mut rest = text;
    while rest.chars().count() > limit {
        let cut = cut_point(rest, limit);
        let (head, tail) = rest.split_at(cut);
        if head.is_empty() {
            break;
        }
        parts.push(Part::Translate(head.to_string()));
        rest = tail;
    }
    if !rest.is_empty() {
        parts.push(Part::Translate(rest.to_string()));
    }
    parts
}

/// Where to cut a piece that is too long: after the last sentence end that
/// fits, or after the last space, or at the limit when it is one long run.
///
/// A cut is only taken from the second half of the piece, so a full stop near
/// the beginning cannot leave many one-word requests behind.
fn cut_point(text: &str, limit: usize) -> usize {
    let floor = limit / 2;
    let mut count = 0;
    let mut sentence = 0;
    let mut space = 0;
    for (index, ch) in text.char_indices() {
        count += 1;
        if count > limit {
            break;
        }
        let end = index + ch.len_utf8();
        if is_sentence_end(ch) {
            sentence = end;
        } else if ch.is_whitespace() {
            space = end;
        }
    }
    if sentence >= floor {
        return sentence;
    }
    if space >= floor {
        return space;
    }
    // One unbroken run, or a break too early to be worth taking: cut at the
    // limit, on a character boundary.
    text.char_indices()
        .nth(limit)
        .map(|(index, _)| index)
        .unwrap_or(text.len())
}

/// Whether a character ends a sentence, in either of the scripts Glossy is
/// likely to be handed.
fn is_sentence_end(ch: char) -> bool {
    matches!(
        ch,
        '.' | '!' | '?' | ';' | '\n' | '。' | '！' | '？' | '；' | '…'
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The choices a page that asked for nothing gets, which is what these
    /// tests exercise unless they say otherwise.
    fn defaults() -> Splitting {
        Splitting::asked(None, None)
    }

    /// Splitting a file and putting it back without translating anything has to
    /// give the file back exactly as it was.
    fn round_trip(format: Format, text: &str) -> String {
        format
            .split(text, defaults())
            .iter()
            .map(|part| match part {
                Part::Keep(text) | Part::Translate(text) => text.as_str(),
            })
            .collect()
    }

    fn parts(format: Format, text: &str) -> Vec<Part> {
        format.split(text, defaults())
    }

    fn translated(format: Format, text: &str) -> Vec<String> {
        parts(format, text)
            .into_iter()
            .filter_map(|part| match part {
                Part::Translate(text) => Some(text),
                Part::Keep(_) => None,
            })
            .collect()
    }

    #[test]
    fn a_text_file_keeps_its_blank_lines_and_translates_its_paragraphs() {
        let source = "First paragraph.\nStill the first.\n\nSecond paragraph.\n";
        assert_eq!(round_trip(Format::Text, source), source);
        assert_eq!(
            translated(Format::Text, source),
            vec![
                "First paragraph.\nStill the first.\n",
                "Second paragraph.\n"
            ]
        );
    }

    #[test]
    fn a_long_paragraph_becomes_several_requests_that_stay_whole_sentences() {
        let sentence = "This is one sentence of a longer paragraph. ";
        let source = sentence.repeat(120);
        let pieces = translated(Format::Text, &source);
        assert!(pieces.len() > 1);
        for piece in &pieces {
            assert!(piece.chars().count() <= MAX_SEGMENT_CHARS);
        }
        assert_eq!(pieces.concat(), source);
        assert!(pieces[0].trim_end().ends_with('.'));
    }

    #[test]
    fn a_run_without_spaces_is_cut_at_the_limit() {
        let source = "汉".repeat(MAX_SEGMENT_CHARS * 2 + 7);
        let pieces = translated(Format::Text, &source);
        assert_eq!(pieces.len(), 3);
        for piece in &pieces {
            assert!(piece.chars().count() <= MAX_SEGMENT_CHARS);
        }
        assert_eq!(pieces.concat(), source);
    }

    #[test]
    fn markdown_keeps_its_structure_and_translates_the_text_between_it() {
        let source = "---\ntitle: Notes\n---\n\n# A heading\n\n- one item\n- two items\n\n\
                      ```rust\nlet untranslated = 1;\n```\n\nA paragraph.\n";
        assert_eq!(round_trip(Format::Markdown, source), source);
        let pieces = translated(Format::Markdown, source);
        assert!(pieces.contains(&"A heading".to_string()));
        assert!(pieces.contains(&"one item".to_string()));
        assert!(pieces.contains(&"A paragraph.\n".to_string()));
        assert!(!pieces.iter().any(|piece| piece.contains("untranslated")));
        assert!(!pieces.iter().any(|piece| piece.contains("title:")));
    }

    #[test]
    fn markdown_keeps_the_numbering_of_an_ordered_list() {
        let source = "1. first\n2. second\n";
        assert_eq!(round_trip(Format::Markdown, source), source);
        assert_eq!(
            translated(Format::Markdown, source),
            vec!["first", "second"]
        );
    }

    #[test]
    fn markdown_does_not_take_emphasis_for_a_list() {
        let source = "**Bold** opening.\n\n---\n";
        assert_eq!(round_trip(Format::Markdown, source), source);
        assert_eq!(
            translated(Format::Markdown, source),
            vec!["**Bold** opening.\n"]
        );
    }

    #[test]
    fn subtitles_translate_only_the_text_of_a_cue() {
        let source = "1\n00:00:01,000 --> 00:00:03,500\nHello there.\nSecond line.\n\n2\n\
                      00:00:04,000 --> 00:00:06,000\nGoodbye.\n";
        assert_eq!(round_trip(Format::Subtitle, source), source);
        assert_eq!(
            translated(Format::Subtitle, source),
            vec!["Hello there.\nSecond line.\n", "Goodbye.\n"]
        );
    }

    #[test]
    fn a_cue_without_a_blank_line_after_it_is_still_found() {
        let source =
            "1\n00:00:01,000 --> 00:00:03,500\nOne.\n2\n00:00:04,000 --> 00:00:06,000\nTwo.\n";
        assert_eq!(round_trip(Format::Subtitle, source), source);
        assert_eq!(
            translated(Format::Subtitle, source),
            vec!["One.\n", "Two.\n"]
        );
    }

    #[test]
    fn the_format_comes_from_the_extension() {
        assert_eq!(Format::of("notes.md"), Some(Format::Markdown));
        assert_eq!(Format::of("NOTES.Markdown"), Some(Format::Markdown));
        assert_eq!(Format::of("captions.srt"), Some(Format::Subtitle));
        assert_eq!(Format::of("readme.txt"), Some(Format::Text));
        assert_eq!(Format::of("report.PDF"), Some(Format::Pdf));
        assert_eq!(Format::of("letter.docx"), Some(Format::Word));
        assert_eq!(Format::of("letter.doc"), None);
        assert_eq!(Format::of("no-extension"), None);
    }

    #[test]
    fn a_translation_is_saved_next_to_the_original() {
        assert_eq!(Format::Pdf.output(), "txt");
        assert_eq!(Format::Word.output(), "docx");
        assert_eq!(Format::Text.output(), "txt");
        assert_eq!(Format::Markdown.output(), "md");
        assert_eq!(Format::Subtitle.output(), "srt");
    }

    #[test]
    fn the_saved_name_names_the_language_it_was_translated_into() {
        assert_eq!(output_name("notes.md", "zh-CN", "md"), "notes.zh-CN.md");
        assert_eq!(
            output_name("C:\\Users\\me\\a.b.srt", "en", "srt"),
            "a.b.en.srt"
        );
        assert_eq!(output_name("notes.md", "  ", "md"), "notes.translated.md");
        assert_eq!(output_name("notes", "en", "txt"), "notes.en.txt");
        assert_eq!(output_name("report.pdf", "ja", "txt"), "report.ja.txt");
    }

    #[test]
    fn utf8_and_utf16_files_are_read_and_their_mark_is_remembered() {
        let (text, bom) = decode("héllo".as_bytes()).expect("plain UTF-8 reads");
        assert_eq!((text.as_str(), bom), ("héllo", false));

        let mut marked = vec![0xEF, 0xBB, 0xBF];
        marked.extend_from_slice("héllo".as_bytes());
        let (text, bom) = decode(&marked).expect("a UTF-8 mark reads");
        assert_eq!((text.as_str(), bom), ("héllo", true));

        let wide: Vec<u8> = "héllo".encode_utf16().flat_map(u16::to_le_bytes).collect();
        let mut marked = vec![0xFF, 0xFE];
        marked.extend_from_slice(&wide);
        let (text, bom) = decode(&marked).expect("UTF-16 reads");
        assert_eq!((text.as_str(), bom), ("héllo", true));
    }

    #[test]
    fn a_short_piece_is_one_request() {
        assert_eq!(
            chunk("Hello.\n", defaults()),
            vec![Part::Translate("Hello.\n".into())]
        );
        assert_eq!(chunk("", defaults()), Vec::<Part>::new());
    }

    /// Opens a file the way the page does, with the choices it sends, and gives
    /// back both the summary and the plan the file was split into.
    fn opened_plan(
        name: &str,
        bytes: &[u8],
        limit: Option<usize>,
        skip: Option<bool>,
    ) -> (Info, Plan) {
        open(name.to_string(), STANDARD.encode(bytes), limit, skip).expect("the file opens")
    }

    /// The longest piece a plan asks to translate.
    fn longest_piece(plan: &Plan) -> usize {
        plan.parts
            .iter()
            .filter_map(|part| match part {
                Part::Translate(segment) => Some(segment.chars().count()),
                Part::Keep(_) => None,
            })
            .max()
            .unwrap_or(0)
    }

    #[test]
    fn the_page_can_ask_for_shorter_pieces() {
        let text = "One sentence here. ".repeat(30);
        let (info, _) = opened_plan(
            "notes.txt",
            text.as_bytes(),
            Some(MAX_SEGMENT_CHARS),
            Some(true),
        );
        assert_eq!(info.segments, 1, "the whole file fits in the default limit");

        let (info, plan) = opened_plan(
            "notes.txt",
            text.as_bytes(),
            Some(MIN_SEGMENT_CHARS),
            Some(true),
        );
        assert!(info.segments > 1, "a shorter limit cuts the file up");
        assert!(longest_piece(&plan) <= MIN_SEGMENT_CHARS);

        // A limit outside the range the backend takes is brought inside it
        // rather than refused, and the next file opens with the default again.
        let (_, plan) = opened_plan("notes.txt", text.as_bytes(), Some(1), Some(true));
        assert!(longest_piece(&plan) <= MIN_SEGMENT_CHARS);
        assert_eq!(
            opened("notes.txt", text.as_bytes())
                .expect("opens")
                .segments,
            1
        );
    }

    #[test]
    fn pieces_that_hold_no_letters_are_left_alone_when_the_page_asks() {
        let text = "12345\n\nHello.\n";
        let (info, plan) = opened_plan("numbers.txt", text.as_bytes(), None, Some(true));
        assert_eq!((info.segments, info.chars), (1, 7));
        assert!(plan.parts.contains(&Part::Keep("12345\n".to_string())));

        let (info, _) = opened_plan("numbers.txt", text.as_bytes(), None, Some(false));
        assert_eq!((info.segments, info.chars), (2, 13));
    }

    #[test]
    fn the_preview_stops_at_a_character_boundary() {
        let text = "汉".repeat(MAX_PREVIEW_CHARS + 10);
        let preview = preview_of(&text);
        assert_eq!(preview.chars().count(), MAX_PREVIEW_CHARS + 1);
        assert!(preview.ends_with('…'));
    }

    /// A PDF with one page whose single line of text says `words`, with the
    /// offsets of its cross reference table counted rather than guessed.
    fn pdf(words: &str) -> Vec<u8> {
        let stream = format!("BT /F1 24 Tf 72 720 Td ({words}) Tj ET");
        let objects = [
            "<< /Type /Catalog /Pages 2 0 R >>".to_string(),
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_string(),
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources \
             << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>"
                .to_string(),
            format!(
                "<< /Length {} >>\nstream\n{stream}\nendstream",
                stream.len()
            ),
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_string(),
        ];
        let mut out = String::from("%PDF-1.4\n");
        let mut offsets = Vec::new();
        for (number, body) in objects.iter().enumerate() {
            offsets.push(out.len());
            out.push_str(&format!("{} 0 obj\n{body}\nendobj\n", number + 1));
        }
        let table = out.len();
        out.push_str(&format!("xref\n0 {}\n", objects.len() + 1));
        out.push_str("0000000000 65535 f \n");
        for offset in &offsets {
            out.push_str(&format!("{offset:010} 00000 n \n"));
        }
        out.push_str(&format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{table}\n%%EOF\n",
            objects.len() + 1
        ));
        out.into_bytes()
    }

    fn opened(name: &str, bytes: &[u8]) -> Result<Info, String> {
        open(name.to_string(), STANDARD.encode(bytes), None, None).map(|(info, _)| info)
    }

    fn refused(name: &str, bytes: &[u8]) -> String {
        match opened(name, bytes) {
            Ok(_) => panic!("`{name}` should have been refused"),
            Err(error) => error,
        }
    }

    fn segments_of(parts: &[Part]) -> Vec<String> {
        parts
            .iter()
            .filter_map(|part| match part {
                Part::Translate(text) => Some(text.clone()),
                Part::Keep(_) => None,
            })
            .collect()
    }

    #[test]
    fn local_preview_does_not_require_a_translation_plan() {
        let result =
            local_preview("book.pdf".into(), STANDARD.encode(pdf("Preview only"))).unwrap();
        assert!(result.sample.contains("Preview only"));
        assert_eq!(
            local_preview("scan.pdf".into(), STANDARD.encode(pdf("")))
                .err()
                .as_deref(),
            Some("document.scan")
        );
        assert!(local_preview("broken.docx".into(), STANDARD.encode("bad")).is_err());
        assert!(local_preview(
            "book.txt".into(),
            STANDARD.encode("X".repeat(MAX_FILE_BYTES + 1))
        )
        .is_err());
    }

    #[test]
    fn a_pdf_is_opened_as_the_text_of_its_pages() {
        let (info, plan) = opened_plan("report.pdf", &pdf("Hello there."), None, None);
        assert_eq!(info.format, "pdf");
        assert!(info.sample.contains("Hello there."), "{}", info.sample);
        assert_eq!(plan.extension, "txt");
        assert_eq!(plan.segments(), 1);
        let segments = segments_of(&plan.parts);
        assert_eq!(segments[0].trim(), "Hello there.");
    }

    #[test]
    fn a_pdf_that_holds_a_picture_instead_of_words_is_refused() {
        let error = refused("scan.pdf", &pdf(""));
        assert!(error.contains("scan"), "{error}");
    }

    #[test]
    fn a_word_document_is_opened_paragraph_by_paragraph() {
        let bytes = crate::docx::tests::package_of(&[(
            "word/document.xml",
            "<?xml version=\"1.0\"?><w:document xmlns:w=\"w\"><w:body>\
             <w:p><w:r><w:t>First line.</w:t></w:r></w:p>\
             <w:p><w:r><w:t>7</w:t></w:r></w:p>\
             <w:p><w:r><w:t>Second line.</w:t></w:r></w:p></w:body></w:document>",
        )]);
        let preview = local_preview("letter.docx".into(), STANDARD.encode(&bytes)).unwrap();
        assert!(preview.sample.contains("First line.\n7\nSecond line."));
        let (info, plan) = opened_plan("letter.docx", &bytes, None, None);
        assert_eq!(info.format, "docx");
        assert_eq!(info.segments, 2);
        assert_eq!(plan.extension, "docx");
        assert_eq!(
            segments_of(&plan.parts),
            vec!["First line.", "Second line."]
        );
        let word = plan.word.as_ref().expect("the document is kept");
        // The paragraph that only holds a number is passed over, so the second
        // translation belongs to the third paragraph.
        assert_eq!(word.paragraphs, vec![0, 2]);
    }

    #[test]
    fn a_file_of_an_unknown_kind_says_what_is_translated() {
        let error = refused("letter.doc", b"whatever");
        assert!(error.contains(".docx"), "{error}");
    }
}
