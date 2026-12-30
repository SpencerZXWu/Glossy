//! Reads a translation out loud with the voices Windows already ships.
//!
//! SAPI is a COM API and a COM object belongs to the apartment that created it,
//! so a single hidden worker thread owns the voice for the whole run: it
//! initialises COM, creates the voice and speaks whatever the interface asks
//! for. Speaking asynchronously keeps the interface responsive, and every new
//! request first purges the queue, so pressing play twice does not queue two
//! readings behind each other but replaces the one that is running.
//!
//! Because the reading itself is asynchronous, the worker keeps watching the
//! voice afterwards and reports when it falls silent, which is what the buttons
//! in the card follow to know when the reading is over.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Condvar, Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use windows::core::{PCWSTR, PWSTR};
use windows::Win32::Media::Speech::{
    ISpObjectToken, ISpObjectTokenCategory, ISpVoice, SpObjectTokenCategory, SpVoice, SPCAT_VOICES,
    SPF_ASYNC, SPF_IS_NOT_XML, SPF_PURGEBEFORESPEAK, SPRS_IS_SPEAKING, SPVOICESTATUS,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_APARTMENTTHREADED,
};

use crate::log::note;
use crate::vitals;

/// How long the interface waits for the worker to report that it has a voice.
const READY_TIMEOUT: Duration = Duration::from_millis(1500);

/// How often the worker asks the voice whether it is still speaking.
const POLL_INTERVAL: Duration = Duration::from_millis(120);

/// How many quiet polls in a row mean the reading has finished. One is not
/// enough: the voice only reports itself as speaking once the first samples
/// reach the device.
const QUIET_POLLS: u32 = 2;

/// What the interface asks the voice to do.
enum Command {
    Speak {
        text: String,
        rate: i32,
        language: Option<String>,
        preferred: String,
        /// The reading this command starts, so a report about it cannot be
        /// mistaken for a report about a later one.
        reading: u64,
    },
    Stop,
}

/// The command queue, created with the worker thread it feeds.
fn commands() -> &'static Mutex<Sender<Command>> {
    COMMANDS.get_or_init(|| {
        let (sender, receiver) = channel();
        if let Err(error) = thread::Builder::new()
            .name("glossy-speech".to_string())
            .spawn(move || worker(receiver))
        {
            note!("Glossy could not start its speech thread: {error}");
        }
        Mutex::new(sender)
    })
}

static COMMANDS: OnceLock<Mutex<Sender<Command>>> = OnceLock::new();

/// Whether the worker was ever asked to do anything, which is not the same as
/// asking for it: starting the thread is how the queue comes into being.
fn started() -> bool {
    COMMANDS.get().is_some()
}

/// Set by the worker once COM and the voice are ready, so `speak` can report a
/// machine that has no voice at all instead of failing silently.
type Readiness = (Mutex<Option<Result<(), String>>>, Condvar);

fn readiness() -> &'static Readiness {
    static READY: OnceLock<Readiness> = OnceLock::new();
    READY.get_or_init(|| (Mutex::new(None), Condvar::new()))
}

/// Whether a reading is in progress, which the card polls to know when its
/// buttons should go back to their resting look.
fn speaking() -> &'static AtomicBool {
    static SPEAKING: OnceLock<AtomicBool> = OnceLock::new();
    SPEAKING.get_or_init(|| AtomicBool::new(false))
}

/// The number of the reading in progress, bumped by everything that starts or
/// ends one so that a late report from a reading that is already over cannot
/// speak for the one that replaced it.
fn generation() -> &'static AtomicU64 {
    static GENERATION: OnceLock<AtomicU64> = OnceLock::new();
    GENERATION.get_or_init(|| AtomicU64::new(0))
}

/// Whether the voice is reading something out loud right now.
pub fn is_speaking() -> bool {
    speaking().load(Ordering::SeqCst)
}

/// Reports `reading` as finished, unless a newer one has taken its place.
fn settle(reading: u64) {
    if generation().load(Ordering::SeqCst) == reading {
        speaking().store(false, Ordering::SeqCst);
    }
}

fn send(command: Command) {
    if let Ok(sender) = commands().lock() {
        let _ = sender.send(command);
    }
}

/// Starts reading `text` out loud, replacing whatever is still being read.
///
/// `language` is the language of the translation, used to pick a voice that
/// pronounces it; the default voice is kept when the machine has no voice for
/// it. `rate` is SAPI's own -10..10 adjustment, where 0 is normal speed.
pub fn speak(
    text: &str,
    rate: i32,
    language: Option<&str>,
    en: &str,
    zh: &str,
) -> Result<(), String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("there is nothing to read".to_string());
    }
    let reading = generation().fetch_add(1, Ordering::SeqCst) + 1;
    // Reported before the worker picks the command up, so the card never sees a
    // quiet voice in the gap between asking and hearing anything.
    speaking().store(true, Ordering::SeqCst);
    let language = reading_language(text, language);
    let preferred = match language.and_then(primary_language_id) {
        Some(9) => en,
        Some(4) => zh,
        _ => "",
    };
    send(Command::Speak {
        preferred: preferred.to_owned(),
        text: text.to_string(),
        rate,
        language: language.map(str::to_string),
        reading,
    });
    let ready = wait_until_ready();
    if ready.is_err() {
        settle(reading);
    }
    ready
}

// Providers sometimes omit the detected source language. Keep numbers and
// punctuation with their sentence, and respect any explicit language.
fn reading_language<'a>(text: &str, language: Option<&'a str>) -> Option<&'a str> {
    if let Some(tag) = language.filter(|tag| !matches!(*tag, "" | "auto" | "und")) {
        return Some(tag);
    }
    let mut latin = false;
    for letter in text.chars().filter(|c| c.is_alphabetic()) {
        if !letter.is_ascii() {
            return None;
        }
        latin = true;
    }
    latin.then_some("en")
}

/// Stops the reading that is in progress.
pub fn stop() {
    // Stopping does not need a voice, so a machine without one is not an error.
    // The generation moves on here as well, so a reading that was already under
    // way cannot report itself finished after the next one has started.
    generation().fetch_add(1, Ordering::SeqCst);
    // Nothing was ever read out loud, and starting the worker now only to drop
    // one message would put a speech thread behind a card that never spoke.
    if !started() {
        return;
    }
    speaking().store(false, Ordering::SeqCst);
    send(Command::Stop);
}

/// Blocks until the worker has reported whether it has a voice.
fn wait_until_ready() -> Result<(), String> {
    let (ready, signal) = readiness();
    let guard = ready
        .lock()
        .map_err(|_| "the speech thread failed".to_string())?;
    if let Some(result) = guard.clone() {
        return result;
    }
    let (guard, timeout) = signal
        .wait_timeout_while(guard, READY_TIMEOUT, |ready| ready.is_none())
        .map_err(|_| "the speech thread failed".to_string())?;
    if timeout.timed_out() && guard.is_none() {
        return Err("the speech voice did not answer".to_string());
    }
    guard.clone().unwrap_or(Ok(()))
}

/// Owns the voice for as long as the application runs.
fn worker(receiver: Receiver<Command>) {
    let voice = unsafe { create_voice() };
    {
        let (ready, signal) = readiness();
        if let Ok(mut slot) = ready.lock() {
            *slot = Some(voice.as_ref().map(|_| ()).map_err(|error| error.clone()));
        }
        signal.notify_all();
    }

    // Without a voice there is nothing to wait for.
    let Ok(voice) = voice else {
        return;
    };
    vitals::voice_created();
    let mut voices: HashMap<String, ISpObjectToken> = HashMap::new();
    // A command that arrived while a reading was being watched, handled by the
    // next turn of this loop.
    let mut queued: Option<Command> = None;
    loop {
        let command = match queued.take() {
            Some(command) => command,
            None => match receiver.recv() {
                Ok(command) => command,
                Err(_) => break,
            },
        };
        match command {
            Command::Speak {
                text,
                rate,
                language,
                preferred,
                reading,
            } => {
                match unsafe {
                    speak_with(
                        &voice,
                        &mut voices,
                        &text,
                        rate,
                        language.as_deref(),
                        &preferred,
                    )
                } {
                    Err(error) => {
                        note!("Glossy could not read the translation out loud: {error}");
                        settle(reading);
                    }
                    // The voice says the words on its own thread, so this one
                    // stays free to keep the queue moving and to watch for the
                    // moment the reading ends.
                    Ok(()) => queued = watch(&voice, &receiver, reading),
                }
            }
            // A null pointer with `SPF_PURGEBEFORESPEAK` drops everything that
            // is still queued, which is how SAPI stops.
            Command::Stop => {
                if let Err(error) = unsafe { voice.Speak(PCWSTR::null(), purge_flag(), None) } {
                    note!("Glossy could not stop reading aloud: {error}");
                }
            }
        }
    }
    drop(voices);
    drop(voice);
    unsafe { CoUninitialize() };
    vitals::voice_released();
}

/// Watches a reading until the voice falls silent, reporting whether it has. A
/// command that arrives first cuts the reading short and is handed back to the
/// loop that owns the voice.
fn watch(voice: &ISpVoice, receiver: &Receiver<Command>, reading: u64) -> Option<Command> {
    let mut quiet = 0;
    loop {
        match receiver.recv_timeout(POLL_INTERVAL) {
            Ok(command) => return Some(command),
            Err(RecvTimeoutError::Disconnected) => {
                settle(reading);
                return None;
            }
            Err(RecvTimeoutError::Timeout) => {}
        }
        if silent(voice) {
            quiet += 1;
            if quiet >= QUIET_POLLS {
                settle(reading);
                return None;
            }
        } else {
            quiet = 0;
        }
    }
}

/// Whether the voice has nothing left to say. A status that cannot be read
/// counts as busy, so a reading is never cut short by a failed call.
fn silent(voice: &ISpVoice) -> bool {
    let mut status: SPVOICESTATUS = unsafe { std::mem::zeroed() };
    if unsafe { voice.GetStatus(&mut status, std::ptr::null_mut()) }.is_err() {
        return false;
    }
    status.dwRunningState & (SPRS_IS_SPEAKING.0 as u32) == 0
}

/// The `dwflags` value `ISpVoice::Speak` expects, which the crate hands over as
/// a newtype.
fn purge_flag() -> u32 {
    SPF_PURGEBEFORESPEAK.0 as u32
}

/// Flags that queue the text and drop what is queued before it.
fn speak_flags() -> u32 {
    (SPF_ASYNC.0 | SPF_PURGEBEFORESPEAK.0 | SPF_IS_NOT_XML.0) as u32
}

/// Initialises COM on this thread and creates the voice.
unsafe fn create_voice() -> Result<ISpVoice, String> {
    let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    // The default voice is created with the voice itself, so no token is chosen
    // here: `SpVoice` is simply the voice the user configured in Windows.
    CoCreateInstance(&SpVoice, None, CLSCTX_ALL)
        .map_err(|error| format!("no speech voice is available ({error})"))
}

/// Speaks one piece of text, choosing a voice for `language` when possible.
unsafe fn speak_with(
    voice: &ISpVoice,
    cache: &mut HashMap<String, ISpObjectToken>,
    text: &str,
    rate: i32,
    language: Option<&str>,
    preferred: &str,
) -> windows::core::Result<()> {
    voice.Speak(PCWSTR::null(), purge_flag(), None)?;
    select_voice(voice, cache, language, preferred)?;
    voice.SetRate(rate.clamp(-10, 10))?;
    let mut wide: Vec<u16> = text.encode_utf16().collect();
    wide.push(0);
    voice.Speak(PCWSTR(wide.as_ptr()), speak_flags(), None)
}

// Remember the system default before switching. A missing language should
// never inherit the previous translation's voice.
unsafe fn select_voice(
    voice: &ISpVoice,
    cache: &mut HashMap<String, ISpObjectToken>,
    language: Option<&str>,
    preferred: &str,
) -> windows::core::Result<()> {
    if !cache.contains_key("") {
        cache.insert(String::new(), voice.GetVoice()?);
    }
    let token = cached_voice(cache, language.unwrap_or_default(), preferred)?;
    voice.SetVoice(token.as_ref().unwrap_or(&cache[""]))
}

/// Finds the voice for `language` once and remembers it, so the token list is
/// only enumerated when a new language appears.
unsafe fn cached_voice(
    cache: &mut HashMap<String, ISpObjectToken>,
    language: &str,
    preferred: &str,
) -> windows::core::Result<Option<ISpObjectToken>> {
    let Some(wanted) = primary_language_id(language) else {
        return Ok(None);
    };
    let key = format!("{wanted}:{preferred}");
    if let Some(token) = cache.get(&key) {
        return Ok(Some(token.clone()));
    }
    // The machine has no voice for this language: the one that is already
    // installed is a better answer than silence.
    let Some(token) = voice_for(wanted, preferred)? else {
        return Ok(None);
    };
    cache.retain(|k, _| !k.starts_with(&format!("{wanted}:")));
    cache.insert(key, token.clone());
    Ok(Some(token))
}

/// The installed voice whose language matches `language`, if there is one.
unsafe fn voice_for(wanted: u16, preferred: &str) -> windows::core::Result<Option<ISpObjectToken>> {
    let mut fallback = None;
    for (name, langs, token) in installed()? {
        if !lcid_matches(&langs, wanted) {
            continue;
        }
        if preferred.is_empty() || name == preferred {
            return Ok(Some(token));
        }
        fallback.get_or_insert(token);
    }
    Ok(fallback)
}

pub fn list_voices() -> Result<Vec<(String, String)>, String> {
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|_| "voice")?;
        let result = installed().map(|voices| {
            let mut rows = Vec::new();
            for (name, langs, _) in voices {
                for (tag, id) in [("en", 9), ("zh", 4)] {
                    if !name.is_empty() && lcid_matches(&langs, id) {
                        rows.push((tag.to_string(), name.clone()));
                    }
                }
            }
            rows
        });
        CoUninitialize();
        result.map_err(|_| "voice".into())
    }
}

unsafe fn installed() -> windows::core::Result<Vec<(String, String, ISpObjectToken)>> {
    let mut rows = Vec::new();
    let category: ISpObjectTokenCategory =
        CoCreateInstance(&SpObjectTokenCategory, None, CLSCTX_ALL)?;
    category.SetId(SPCAT_VOICES, false)?;
    let tokens = category.EnumTokens(PCWSTR::null(), PCWSTR::null())?;
    let mut count = 0u32;
    tokens.GetCount(&mut count)?;
    for index in 0..count {
        let token = tokens.Item(index)?;
        // Desktop SAPI voices store Language under Attributes, not on the token.
        let key = windows::core::w!("Language");
        let Ok(value) = token
            .OpenKey(windows::core::w!("Attributes"))
            .and_then(|attributes| attributes.GetStringValue(key))
            .or_else(|_| token.GetStringValue(key))
        else {
            continue;
        };
        if let Some(langs) = take_pwstr(value) {
            let name = token
                .GetStringValue(PCWSTR::null())
                .ok()
                .and_then(|p| take_pwstr(p))
                .unwrap_or_default();
            rows.push((name, langs, token));
        }
    }
    Ok(rows)
}

/// Copies a string the API allocated and releases it again.
unsafe fn take_pwstr(value: PWSTR) -> Option<String> {
    if value.is_null() {
        return None;
    }
    let text = value.to_string().ok();
    CoTaskMemFree(Some(value.0 as *const core::ffi::c_void));
    text
}

/// True when the `Language` attribute of a voice, a hexadecimal LCID or a list
/// of them, names the language `wanted`.
fn lcid_matches(attribute: &str, wanted: u16) -> bool {
    attribute
        .split([',', ';'])
        .any(|value| parse_lcid(value) == Some(wanted))
}

/// The primary language part of a hexadecimal LCID, e.g. `409` -> English.
fn parse_lcid(value: &str) -> Option<u16> {
    let value = value.trim();
    let lcid = u16::from_str_radix(value, 16).ok()?;
    Some(lcid & 0x3FF)
}

/// The primary language id Windows uses for a language code such as `zh-CN`.
fn primary_language_id(language: &str) -> Option<u16> {
    let primary = language
        .split(['-', '_'])
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    Some(match primary.as_str() {
        "ar" => 0x01,
        "zh" => 0x04,
        "cs" => 0x05,
        "da" => 0x06,
        "de" => 0x07,
        "el" => 0x08,
        "en" => 0x09,
        "es" => 0x0A,
        "fi" => 0x0B,
        "fr" => 0x0C,
        "he" => 0x0D,
        "hu" => 0x0E,
        "is" => 0x0F,
        "it" => 0x10,
        "ja" => 0x11,
        "ko" => 0x12,
        "nl" => 0x13,
        "no" | "nb" => 0x14,
        "pl" => 0x15,
        "pt" => 0x16,
        "ro" => 0x18,
        "ru" => 0x19,
        "hr" | "sr" => 0x1A,
        "sk" => 0x1B,
        "sq" => 0x1C,
        "sv" => 0x1D,
        "th" => 0x1E,
        "tr" => 0x1F,
        "ur" => 0x20,
        "id" => 0x21,
        "uk" => 0x22,
        "be" => 0x23,
        "sl" => 0x24,
        "et" => 0x25,
        "lv" => 0x26,
        "lt" => 0x27,
        "fa" => 0x29,
        "vi" => 0x2A,
        "hy" => 0x2B,
        "az" => 0x2C,
        "eu" => 0x2D,
        "mk" => 0x2F,
        "af" => 0x36,
        "ka" => 0x37,
        "fo" => 0x38,
        "hi" => 0x39,
        "ms" => 0x3E,
        "kk" => 0x3F,
        "sw" => 0x41,
        "uz" => 0x43,
        "bn" => 0x45,
        "pa" => 0x46,
        "gu" => 0x47,
        "or" => 0x48,
        "ta" => 0x49,
        "te" => 0x4A,
        "kn" => 0x4B,
        "ml" => 0x4C,
        "mr" => 0x4E,
        "mn" => 0x50,
        "cy" => 0x52,
        "gl" => 0x56,
        "ne" => 0x61,
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_and_symbols_keep_the_sentence_language() {
        for sentence in [
            "there are 5 apples",
            "Save 12.5% today!",
            "It costs $3.50",
            "5 < 7 is true",
        ] {
            assert_eq!(reading_language(sentence, Some("auto")), Some("en"));
            assert_eq!(reading_language(sentence, None), Some("en"));
        }
        assert_eq!(reading_language("50%", Some("en-US")), Some("en-US"));
        assert_eq!(reading_language("50%", None), None);
        assert_eq!(reading_language("Il y a 5 pommes", Some("fr")), Some("fr"));
        assert_eq!(
            reading_language("有 5 个苹果", Some("zh-CN")),
            Some("zh-CN")
        );
        assert_eq!(reading_language("苹果 5 kg", None), None);
    }

    #[test]
    #[ignore = "requires installed Chinese and English Windows SAPI voices"]
    fn windows_switches_from_chinese_to_english_without_playback() {
        unsafe {
            let choices = list_voices().unwrap();
            let english = choices.iter().find(|(lang, _)| lang == "en").unwrap();
            let voice = create_voice().unwrap();
            let mut cache = HashMap::new();
            for (text, lang, expected) in [
                ("有 5 个苹果", "zh-CN", 4),
                ("there are 5 apples", "auto", 9),
            ] {
                let tag = reading_language(text, Some(lang)).unwrap();
                select_voice(&voice, &mut cache, Some(tag), "").unwrap();
                let selected = voice.GetVoice().unwrap();
                let attrs = selected.OpenKey(windows::core::w!("Attributes")).unwrap();
                let value =
                    take_pwstr(attrs.GetStringValue(windows::core::w!("Language")).unwrap())
                        .unwrap();
                assert!(lcid_matches(&value, expected));
            }
            select_voice(&voice, &mut cache, Some("en"), &english.1).unwrap();
            let selected = voice.GetVoice().unwrap();
            assert_eq!(
                take_pwstr(selected.GetStringValue(PCWSTR::null()).unwrap()).unwrap(),
                english.1
            );
            drop(selected);
            drop(cache);
            drop(voice);
            CoUninitialize();
        }
    }

    #[test]
    fn a_voice_is_matched_by_the_language_of_the_translation() {
        assert_eq!(primary_language_id("en"), Some(0x09));
        assert_eq!(primary_language_id("en-US"), Some(0x09));
        assert_eq!(primary_language_id("zh-CN"), Some(0x04));
        assert_eq!(primary_language_id("pt_BR"), Some(0x16));
        assert_eq!(primary_language_id("JA"), Some(0x11));
        // A language Windows has no id for leaves the default voice in place.
        assert_eq!(primary_language_id("xx"), None);
        assert_eq!(primary_language_id(""), None);
    }

    #[test]
    fn the_language_attribute_of_a_voice_is_read_as_a_hexadecimal_lcid() {
        assert!(lcid_matches("409", 0x09));
        assert!(lcid_matches("804", 0x04));
        // Some voices list more than one language.
        assert!(lcid_matches("409,809", 0x09));
        assert!(lcid_matches(" 411 ", 0x11));
        assert!(!lcid_matches("409", 0x04));
        assert!(!lcid_matches("", 0x09));
    }
}
