//! The text around the current selection, read through UI Automation.
//!
//! Browsers, Word and most readers expose their text this way; a program that
//! does not (a terminal, a canvas application) answers with nothing, which is
//! why every call returns an `Option` rather than an error.

use std::sync::{mpsc, OnceLock};
use std::time::{Duration, Instant};
use windows::core::BSTR;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation2, IUIAutomationTextPattern, IUIAutomationTextRange,
    IUIAutomationTextRangeArray, TextUnit, TextUnit_Line, TextUnit_Paragraph, UIA_TextPatternId,
};

// Provider timeouts do not cover COM initialization, teardown or the full
// sequence of calls. Bound the entire read and never queue unlimited work.
type Job = Box<dyn FnOnce() + Send>;
fn bounded_read<T: Send + 'static>(read: impl FnOnce() -> Option<T> + Send + 'static) -> Option<T> {
    static QUEUE: OnceLock<mpsc::SyncSender<Job>> = OnceLock::new();
    let queue = QUEUE.get_or_init(|| {
        let (tx, rx) = mpsc::sync_channel::<Job>(1);
        std::thread::spawn(move || {
            for job in rx {
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(job));
            }
        });
        tx
    });
    let deadline = Instant::now() + Duration::from_millis(450);
    let (tx, rx) = mpsc::channel();
    queue
        .try_send(Box::new(move || {
            if Instant::now() < deadline {
                let _ = tx.send(read());
            }
        }))
        .ok()?;
    match rx.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
        Ok(value) => value,
        Err(_) => {
            crate::log::note!("glossy: accessibility read unavailable");
            None
        }
    }
}

/// A unit of text a selection can be expanded to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Unit {
    /// The line the selection sits on.
    Line,
    /// The paragraph the selection sits in, which a provider that does not
    /// support paragraph units reports as its whole document.
    Paragraph,
}

impl Unit {
    fn raw(self) -> TextUnit {
        match self {
            Unit::Line => TextUnit_Line,
            Unit::Paragraph => TextUnit_Paragraph,
        }
    }
}

/// The text of the `unit` around the current selection, when it can be read.
pub fn text_of(unit: Unit) -> Option<String> {
    bounded_read(move || {
        // UI Automation needs COM, and the caller is a worker thread that has not
        // initialised it yet.
        let started = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok();
        let text = unsafe { read_enclosing(unit) };
        if started {
            unsafe { CoUninitialize() };
        }
        text
    })
}

/// Whether the focused element holds a text selection right now.
///
/// `Some(true)` and `Some(false)` are answers; `None` means the element exposes
/// no text at all to ask — a canvas, a custom-drawn list, a picture viewer — and
/// the caller has to fall back on what it did before.
///
/// Read-only, and cheap next to what it saves: pressing the copy shortcut to find
/// out what is selected *does* change things, and this is the question that
/// avoids asking it.
pub fn has_selection() -> Option<bool> {
    bounded_read(|| {
        let started = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok();
        let answer = unsafe { read_selection_state() };
        if started {
            unsafe { CoUninitialize() };
        }
        answer
    })
}

// A slow provider must not hold the single selection worker for seconds.
unsafe fn bounded_automation() -> Option<IUIAutomation2> {
    let automation: IUIAutomation2 = CoCreateInstance(&CUIAutomation8, None, CLSCTX_ALL).ok()?;
    automation.SetConnectionTimeout(400).ok()?;
    automation.SetTransactionTimeout(400).ok()?;
    Some(automation)
}

unsafe fn read_selection_state() -> Option<bool> {
    let automation = bounded_automation()?;
    let element = automation.GetFocusedElement().ok()?;
    let pattern: IUIAutomationTextPattern = element.GetCurrentPatternAs(UIA_TextPatternId).ok()?;
    let ranges: IUIAutomationTextRangeArray = pattern.GetSelection().ok()?;
    // A provider reports "nothing selected" either as an empty array or as one
    // collapsed range, and both read as empty text.
    for index in 0..ranges.Length().ok()? {
        let range = ranges.GetElement(index).ok()?;
        let text = range.GetText(-1).ok()?;
        if !text.to_string().trim().is_empty() {
            return Some(true);
        }
    }
    Some(false)
}

unsafe fn read_enclosing(unit: Unit) -> Option<String> {
    let automation = bounded_automation()?;
    let element = automation.GetFocusedElement().ok()?;
    let pattern: IUIAutomationTextPattern = element.GetCurrentPatternAs(UIA_TextPatternId).ok()?;
    let ranges: IUIAutomationTextRangeArray = pattern.GetSelection().ok()?;
    let range = ranges.GetElement(0).ok()?;
    let text = expand(&range, unit)?;
    (!text.trim().is_empty()).then_some(text)
}

/// Expands a copy of `range` to the unit around it and returns its text.
unsafe fn expand(range: &IUIAutomationTextRange, unit: Unit) -> Option<String> {
    // The range is expanded in place, so the caller keeps the original.
    let range = range.clone();
    range.ExpandToEnclosingUnit(unit.raw()).ok()?;
    let text: BSTR = range.GetText(-1).ok()?;
    Some(text.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stalled_read_does_not_hold_up_selection_or_leak_its_late_result() {
        let (release, wait) = mpsc::channel();
        let result = bounded_read(move || {
            wait.recv_timeout(Duration::from_secs(3)).ok()?;
            Some(1)
        });
        assert_eq!(result, None);
        release.send(()).unwrap();
        assert_eq!(bounded_read(|| Some(2)), Some(2));
    }
}
