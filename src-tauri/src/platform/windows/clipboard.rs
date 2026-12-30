//! Clipboard access plus the "press Ctrl+C and watch the clipboard" trick that
//! reads the current text selection out of the foreground application.

use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData,
    GetClipboardSequenceNumber, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{
    GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE,
};

use crate::vitals;

/// `CF_UNICODETEXT`; declared locally so no extra Win32 feature is required.
const CF_UNICODETEXT: u32 = 13;

/// Formats that publish a GDI handle instead of a block of memory. Their content
/// cannot be read with the global memory functions, and locking one of those
/// handles as if it were memory corrupts the heap. The picture itself is also on
/// the clipboard as `CF_DIB`, which is captured normally.
const CF_BITMAP: u32 = 2;
const CF_PALETTE: u32 = 9;
const CF_ENHMETAFILE: u32 = 14;

fn is_handle_format(format: u32) -> bool {
    matches!(format, CF_BITMAP | CF_PALETTE | CF_ENHMETAFILE)
}

const MAX_TEXT_BYTES: usize = 1 << 21;
static CAPTURE_BUSY: AtomicU32 = AtomicU32::new(0);
static INTERNAL_SEQUENCE: AtomicU32 = AtomicU32::new(0);

pub fn collection_sample(after: u32) -> (u32, Option<String>) {
    use windows::Win32::System::DataExchange::GetClipboardOwner;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetAncestor, GetWindowThreadProcessId, GA_ROOTOWNER,
    };
    let sequence = sequence_number();
    if sequence == after
        || CAPTURE_BUSY.load(Ordering::SeqCst) > 0
        || sequence == OWN_SEQUENCE.load(Ordering::Relaxed)
        || sequence == INTERNAL_SEQUENCE.load(Ordering::SeqCst)
        || super::desktop::foreground_is_self()
    {
        return (sequence, None);
    }
    let external = unsafe {
        GetClipboardOwner().ok().is_some_and(|owner| {
            let root = GetAncestor(owner, GA_ROOTOWNER);
            let mut pid = 0;
            GetWindowThreadProcessId(root, Some(&mut pid));
            pid != 0 && pid != std::process::id()
        })
    };
    if !external {
        return (sequence, None);
    }
    let text = read_copied_text();
    if sequence != sequence_number()
        || CAPTURE_BUSY.load(Ordering::SeqCst) > 0
        || sequence == INTERNAL_SEQUENCE.load(Ordering::SeqCst)
    {
        return (sequence, None);
    }
    (sequence, text.filter(|text| !text.trim().is_empty()))
}

/// `CF_HDROP`, the list of files a copy in the file explorer publishes.
const CF_HDROP: u32 = 15;

/// How often the clipboard is looked at again after a restore, and how long to
/// wait in between. Short enough that a copy the user makes right afterwards
/// survives.
const RESTORE_SETTLE_TRIES: usize = 4;
const RESTORE_SETTLE_INTERVAL: Duration = Duration::from_millis(20);

/// How long a copy is given to appear on the clipboard, and how often it is
/// looked at while waiting. The first look happens right away because most
/// applications are already done by then; the time is a ceiling, not a wait.
const COPY_SETTLE: Duration = Duration::from_millis(20);
const COPY_SETTLE_STEP: Duration = Duration::from_millis(4);

/// Upper bound for a single captured format; larger payloads are skipped rather
/// than copied into memory (a 4K screenshot is well below this).
const MAX_FORMAT_BYTES: usize = 1 << 26;

/// Clipboard sequence number of the last write this program made.
///
/// A restore puts the text that was on the clipboard before the capture back,
/// and a second trigger landing right afterwards would otherwise see that write
/// as a fresh copy and translate the restored text - the popup that appeared out
/// of nowhere when nothing had been selected.
static OWN_SEQUENCE: AtomicU32 = AtomicU32::new(0);

/// Remembers the sequence number of a write just performed.
fn note_own_write() {
    OWN_SEQUENCE.store(sequence_number(), Ordering::Relaxed);
}

fn open() -> bool {
    let opened = unsafe { OpenClipboard(None) }.is_ok();
    if opened {
        vitals::clipboard_opened();
    }
    opened
}

/// Gives the clipboard back. Every open in this module goes through `open` or
/// `open_retry` and has to come back here, which is what the counters watch.
fn close() {
    unsafe {
        let _ = CloseClipboard();
    }
    vitals::clipboard_closed();
}

fn open_retry() -> bool {
    // The clipboard is often briefly locked by the application that just wrote to it.
    for _ in 0..12 {
        if open() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
    false
}

/// Reads the current unicode text content of the clipboard.
pub fn read_text() -> Option<String> {
    if !open_retry() {
        return None;
    }
    let text = read_text_locked();
    close();
    text
}

fn read_text_locked() -> Option<String> {
    unsafe {
        let handle = GetClipboardData(CF_UNICODETEXT).ok()?;
        if handle.0.is_null() {
            return None;
        }
        let block = HGLOBAL(handle.0);
        let ptr = GlobalLock(block);
        if ptr.is_null() {
            return None;
        }
        let mut length = 0usize;
        let words = ptr as *const u16;
        while length * 2 < MAX_TEXT_BYTES && *words.add(length) != 0 {
            length += 1;
        }
        let slice = std::slice::from_raw_parts(words, length);
        let text = String::from_utf16_lossy(slice);
        let _ = GlobalUnlock(block);
        Some(text)
    }
}

/// Replaces the clipboard content with `text`.
pub fn write_text(text: &str) -> bool {
    let mut utf16: Vec<u16> = text.encode_utf16().collect();
    utf16.push(0);
    let bytes = utf16.len() * 2;

    unsafe {
        let Ok(block) = GlobalAlloc(GMEM_MOVEABLE, bytes) else {
            return false;
        };
        if block.0.is_null() {
            return false;
        }
        let memory = GlobalLock(block);
        if memory.is_null() {
            let _ = GlobalFree(Some(block));
            return false;
        }
        std::ptr::copy_nonoverlapping(utf16.as_ptr(), memory as *mut u16, utf16.len());
        let _ = GlobalUnlock(block);

        if !open_retry() {
            let _ = GlobalFree(Some(block));
            return false;
        }
        let _ = EmptyClipboard();
        // Ownership of the block transfers to the clipboard on success.
        let stored = SetClipboardData(CF_UNICODETEXT, Some(HANDLE(block.0))).is_ok();
        close();
        if !stored {
            let _ = GlobalFree(Some(block));
        }
        if stored {
            note_own_write();
        }
        stored
    }
}

pub fn sequence_number() -> u32 {
    unsafe { GetClipboardSequenceNumber() }
}

/// Reads the text the copy shortcut just put on the clipboard.
///
/// A copy in the file explorer publishes the selected files as `CF_HDROP`
/// alongside the path it also offers as text; that path is not a selection the
/// user wants translated.
fn read_copied_text() -> Option<String> {
    if !open_retry() {
        return None;
    }
    let text = read_copied_text_locked();
    close();
    text
}

/// Reads the copied text once, without waiting for the clipboard to open.
///
/// Used while a copy is being waited for: a clipboard that a writing
/// application still holds is worth another look in a few milliseconds rather
/// than the ten `open_retry` would spend.
fn read_copied_text_now() -> Option<String> {
    if !open() {
        return None;
    }
    let text = read_copied_text_locked();
    close();
    text
}

fn read_copied_text_locked() -> Option<String> {
    if unsafe { GetClipboardData(CF_HDROP) }.is_ok() {
        return None;
    }
    read_text_locked()
}

/// Reads the copied text, giving a slow application `COPY_SETTLE` to publish it.
fn read_copied_text_settled() -> Option<String> {
    let deadline = Instant::now() + COPY_SETTLE;
    loop {
        if let Some(text) = read_copied_text_now().filter(|text| !text.trim().is_empty()) {
            return Some(text);
        }
        if Instant::now() >= deadline {
            break;
        }
        std::thread::sleep(COPY_SETTLE_STEP);
    }
    // Nothing readable in that time: this is where a clipboard that is still
    // held by the writing application is waited out properly, which is what the
    // fixed sleep before the first read used to do for every copy.
    read_copied_text()
}

/// A verbatim copy of everything the clipboard holds.
///
/// The Ctrl+C used to read a selection replaces the whole clipboard, so keeping
/// only its text would make images and file lists disappear for good.
struct Snapshot {
    entries: Vec<(u32, Vec<u8>)>,
}

impl Snapshot {
    /// Captures every published format, or `None` when the clipboard is empty.
    fn of_clipboard() -> Option<Snapshot> {
        if !open_retry() {
            return None;
        }
        let entries = unsafe { collect_formats() };
        close();
        if entries.is_empty() {
            None
        } else {
            Some(Snapshot { entries })
        }
    }

    /// Writes the captured formats back over the text we copied.
    fn restore(&self) {
        if self.entries.is_empty() || !open_retry() {
            return;
        }
        unsafe {
            let _ = EmptyClipboard();
            for (format, bytes) in &self.entries {
                put_format(*format, bytes);
            }
            close();
        }
        note_own_write();
    }

    /// Restores, then repairs the clipboard if it changes again right away.
    ///
    /// Some applications fill the clipboard from a worker thread, so their write
    /// can land just after ours and undo the restore. A copy the user makes
    /// themselves also bumps the sequence number, which is why this only watches
    /// the clipboard for a moment instead of keeping an eye on it.
    fn restore_settled(&self) {
        self.restore();
        let mut ours = sequence_number();
        for _ in 0..RESTORE_SETTLE_TRIES {
            std::thread::sleep(RESTORE_SETTLE_INTERVAL);
            let current = sequence_number();
            if current == ours {
                return;
            }
            self.restore();
            ours = sequence_number();
        }
    }
}

unsafe fn collect_formats() -> Vec<(u32, Vec<u8>)> {
    let mut entries = Vec::new();
    let mut format = EnumClipboardFormats(0);
    while format != 0 {
        // `EnumClipboardFormats` only reports formats that really exist, so no
        // synthesized duplicates (CF_TEXT and friends) end up in the list.
        if !is_handle_format(format) {
            if let Some(bytes) = format_bytes(format) {
                entries.push((format, bytes));
            }
        }
        format = EnumClipboardFormats(format);
    }
    entries
}

/// Copies one format out of the clipboard. Formats that are rendered on demand
/// (no handle yet) or cannot be locked are skipped instead of aborting the run.
unsafe fn format_bytes(format: u32) -> Option<Vec<u8>> {
    let handle = GetClipboardData(format).ok()?;
    if handle.0.is_null() {
        return None;
    }
    let block = HGLOBAL(handle.0);
    let published = GlobalSize(block);
    if published == 0 || published > MAX_FORMAT_BYTES {
        return None;
    }
    let ptr = GlobalLock(block);
    if ptr.is_null() {
        return None;
    }
    let bytes = std::slice::from_raw_parts(ptr as *const u8, published).to_vec();
    let _ = GlobalUnlock(block);
    Some(bytes)
}

/// Puts one captured format back; ownership of the block moves to the clipboard
/// on success and is released again on failure.
unsafe fn put_format(format: u32, bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return false;
    }
    let Ok(block) = GlobalAlloc(GMEM_MOVEABLE, bytes.len()) else {
        return false;
    };
    if block.0.is_null() {
        return false;
    }
    let memory = GlobalLock(block);
    if memory.is_null() {
        let _ = GlobalFree(Some(block));
        return false;
    }
    std::ptr::copy_nonoverlapping(bytes.as_ptr(), memory as *mut u8, bytes.len());
    let _ = GlobalUnlock(block);
    if SetClipboardData(format, Some(HANDLE(block.0))).is_ok() {
        return true;
    }
    let _ = GlobalFree(Some(block));
    false
}

/// Result of attempting to lift the current selection from another application.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Capture {
    Text(String),
    /// Nothing was selected in the foreground application.
    NoSelection,
    /// The clipboard never changed, so the copy shortcut was ignored.
    NoResponse,
}

/// The clipboard content a capture lifted, owed back to the clipboard.
///
/// The restore is handed out rather than performed inside the capture because
/// it waits up to `RESTORE_SETTLE_TRIES * RESTORE_SETTLE_INTERVAL` for the
/// application that was copied from to stop writing, and the popup has no
/// reason to wait for that. Dropping it performs the restore, so no path can
/// skip it — not even the ones that end up showing nothing.
pub struct Pending {
    snapshot: Snapshot,
}

impl Drop for Pending {
    fn drop(&mut self) {
        self.snapshot.restore_settled();
    }
}

/// Presses Ctrl+C and waits for the clipboard to change.
///
/// With `restore` set, the clipboard is captured beforehand and written back
/// once the selection has been read out of it; the caller owns that restore and
/// decides when it happens.
pub fn capture_selection(restore: bool) -> (Capture, Option<Pending>) {
    struct CollectionGuard;
    impl Drop for CollectionGuard {
        fn drop(&mut self) {
            INTERNAL_SEQUENCE.store(sequence_number(), Ordering::SeqCst);
            CAPTURE_BUSY.fetch_sub(1, Ordering::SeqCst);
        }
    }
    CAPTURE_BUSY.fetch_add(1, Ordering::SeqCst);
    let _collection_guard = CollectionGuard;
    let snapshot = if restore {
        Snapshot::of_clipboard()
    } else {
        None
    };
    let before = sequence_number();
    // A restore of an earlier capture may still be in flight, and that write must
    // not be mistaken for the answer to this copy.
    let own = OWN_SEQUENCE.load(Ordering::Relaxed);

    super::desktop::note_focus_owner();
    super::input::send_copy();

    let deadline = Instant::now() + Duration::from_millis(700);
    let mut changed = false;
    while Instant::now() < deadline {
        let current = sequence_number();
        if current != before && current != own {
            changed = true;
            break;
        }
        std::thread::sleep(Duration::from_millis(8));
    }

    if !changed {
        // The clipboard still holds what the snapshot holds, so there is nothing
        // to put back and nothing is owed.
        return (Capture::NoResponse, None);
    }

    // The foreground application may still be filling the clipboard, so the
    // text is waited for rather than read once - but only for as long as it
    // takes to appear.
    let captured = read_copied_text_settled();
    let result = match captured {
        Some(text) if !text.trim().is_empty() => Capture::Text(text),
        _ => Capture::NoSelection,
    };

    // An empty clipboard is left as it is, so the copied selection stays available.
    let pending = snapshot.map(|snapshot| Pending { snapshot });

    (result, pending)
}

/// Puts `text` on the clipboard, used by the popup copy button.
pub fn copy_to_clipboard(text: &str) -> bool {
    if text.is_empty() {
        return false;
    }
    write_text(text)
}

/// How long the translation is left on the clipboard for the paste to be read
/// out of it. A receiving application reads it within milliseconds; the wait is
/// only there so that putting the old content back cannot beat the paste.
const PASTE_SETTLE: Duration = Duration::from_millis(250);

/// Writes `text` over the current selection of the application the text was
/// read from.
///
/// The mirror image of a capture: the selection was read with Ctrl+C, so it is
/// written back with the translation on the clipboard and Ctrl+V. With `restore`
/// set, what the clipboard held is put back once the paste has been made.
///
/// A paste lands in whichever window is in front, and the card can be in front
/// because it was clicked - so the window the selection came from is put back
/// there first, and the selection the translation belongs to is still there.
pub fn replace_selection(text: &str, restore: bool) -> bool {
    if text.is_empty() {
        return false;
    }
    // Read before the translation is put on the clipboard, because that write
    // is what would otherwise be captured as "what the clipboard held".
    let snapshot = if restore {
        Snapshot::of_clipboard()
    } else {
        None
    };
    if !write_text(text) {
        return false;
    }

    let handover = super::desktop::restore_focus_owner();
    super::input::send_paste();

    std::thread::sleep(PASTE_SETTLE);
    drop(handover);
    if let Some(snapshot) = snapshot {
        snapshot.restore_settled();
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reading_the_clipboard_gives_it_back() {
        let _guard = vitals::CLIPBOARD_TEST.lock().unwrap();
        // Whatever is on the clipboard, the open this takes has to be closed
        // again: the counter is what says so, and a run that leaks locks the
        // clipboard for every other application.
        let _ = read_text();
        let _ = Snapshot::of_clipboard();
        assert_eq!(vitals::snapshot().clipboard_outstanding(), 0);
    }

    #[test]
    fn skips_the_formats_that_are_gdi_handles() {
        assert!(is_handle_format(CF_BITMAP));
        assert!(is_handle_format(CF_PALETTE));
        assert!(is_handle_format(CF_ENHMETAFILE));
        // The memory based formats are the ones worth capturing.
        assert!(!is_handle_format(3));
        assert!(!is_handle_format(8));
        assert!(!is_handle_format(CF_UNICODETEXT));
        assert!(!is_handle_format(15));
        assert!(!is_handle_format(17));
    }
}
