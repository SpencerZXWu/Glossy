//! The low level mouse hook and the message loop that delivers it.
//!
//! Windows calls a `WH_MOUSE_LL` hook on the thread that installed it and
//! silently drops hooks whose callback blocks, so the callback here does
//! nothing but decode the click and hand it to the handler the application
//! installed. The message loop belongs to this module because the hook cannot
//! fire without one, and the global accelerator rides the same loop — hotkeys
//! are posted to the thread that registered them.

use std::cell::{Cell, RefCell};
use std::time::{Duration, Instant};
use windows::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;

use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetMessageW, KillTimer, SetTimer, SetWindowsHookExW, UnhookWindowsHookEx, MSG,
    MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_TIMER,
};

use super::hotkey;
use crate::vitals;

/// One left button event, in physical screen pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Click {
    /// True for the press, false for the release.
    pub pressed: bool,
    pub time_ms: u32,
    pub x: i32,
    pub y: i32,
}

pub fn double_click_ms() -> u32 {
    unsafe { GetDoubleClickTime() }
}

// A moved cursor with no callback is stronger evidence than inactivity alone.
// A long gap between timer messages can indicate a resume from sleep.
fn needs_refresh(active: bool, moved: bool, quiet: Duration, gap: Duration) -> bool {
    gap >= Duration::from_secs(4) || (!active && (moved || quiet >= Duration::from_secs(5)))
}

struct Handlers {
    click: Box<dyn FnMut(Click)>,
    reload: Box<dyn FnMut()>,
    fire: Box<dyn FnMut(hotkey::Slot)>,
}

thread_local! {
    static ACTIVE: Cell<bool> = const { Cell::new(false) };
    static HANDLERS: RefCell<Option<Handlers>> = const { RefCell::new(None) };
}

unsafe extern "system" fn mouse_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        ACTIVE.set(true);
        let message = wparam.0 as u32;
        if message == WM_LBUTTONDOWN || message == WM_LBUTTONUP {
            vitals::hook_event();
            let info = unsafe { &*(lparam.0 as *const MSLLHOOKSTRUCT) };
            let click = Click {
                pressed: message == WM_LBUTTONDOWN,
                time_ms: info.time,
                x: info.pt.x,
                y: info.pt.y,
            };
            guarded("the mouse hook", || {
                with_handlers(|handlers| (handlers.click)(click))
            });
        }
    }

    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// Runs one of the handlers, keeping a panic in it from ending the loop.
///
/// Windows calls the hook back on this thread, and a panic that unwound out of
/// it would leave through an `extern` boundary, which aborts the process: the
/// notification area icon would go with it even though the click that failed had
/// nothing to do with it. A failure is written down instead, and the hook stays
/// installed to answer the next click.
fn guarded(what: &str, action: impl FnOnce()) {
    let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(action));
    if let Err(payload) = outcome {
        crate::log::note!(
            "glossy: {what} failed: {}",
            crate::log::panic_message(&*payload)
        );
    }
}

/// Installs the hook and runs the message loop under it until the loop ends.
///
/// `on_click` sees every left button event, `on_reload` is called when the
/// settings that pick the accelerators have changed, and `on_fire` with the
/// slot that was pressed. Blocks the calling thread, so the caller owns a
/// thread for it, and returns `Err` when the hook could not be installed — in
/// which case no accelerator is registered either, since they are delivered
/// through this same loop.
pub fn run(
    on_click: impl FnMut(Click) + 'static,
    on_reload: impl FnMut() + 'static,
    on_fire: impl FnMut(hotkey::Slot) + 'static,
) -> Result<(), String> {
    HANDLERS.with(|handlers| {
        *handlers.borrow_mut() = Some(Handlers {
            click: Box::new(on_click),
            reload: Box::new(on_reload),
            fire: Box::new(on_fire),
        });
    });

    unsafe {
        // The handle is kept alive for the lifetime of the message loop, and
        // given back when the loop ends: a hook left installed would keep this
        // module on the stack of every click of the desktop.
        let mut hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook), None, 0)
            .map_err(|error| format!("could not install the mouse hook: {error}"))?;
        let timer = SetTimer(None, 0, 1000, None);
        if timer == 0 {
            let _ = UnhookWindowsHookEx(hook);
            return Err("could not start mouse hook watchdog".into());
        }
        vitals::hook_installed();

        hotkey::register_loop_thread();
        with_handlers(|handlers| (handlers.reload)());

        let mut last_tick = Instant::now();
        let mut last_event = last_tick;
        let mut cursor = super::desktop::cursor_pos();
        let mut message = MSG::default();
        // A message loop is required for low level hooks to be delivered.
        loop {
            let status = GetMessageW(&mut message, None, 0, 0).0;
            if status <= 0 {
                break;
            }
            if message.message == WM_TIMER && message.wParam.0 == timer {
                let now = Instant::now();
                let next_cursor = super::desktop::cursor_pos();
                let active = ACTIVE.replace(false);
                if active {
                    last_event = now;
                }
                let refresh = needs_refresh(
                    active,
                    cursor != next_cursor,
                    now - last_event,
                    now - last_tick,
                );
                cursor = next_cursor;
                last_tick = now;
                if refresh {
                    last_event = now;
                    match SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook), None, 0) {
                        Ok(next) => {
                            let _ = UnhookWindowsHookEx(hook);
                            hook = next;
                            vitals::hook_uninstalled();
                            vitals::hook_installed();
                        }
                        Err(error) => crate::log::note!("glossy: hook refresh failed: {error}"),
                    }
                }
                continue;
            }
            if message.message == hotkey::WM_RELOAD {
                guarded("reloading the accelerator", || {
                    with_handlers(|handlers| (handlers.reload)())
                });
            } else if let Some(slot) = hotkey::slot_of(message.message, message.wParam.0) {
                // Never block: the hook has to stay responsive.
                guarded("the accelerator", || {
                    with_handlers(|handlers| (handlers.fire)(slot))
                });
            }
        }

        let _ = KillTimer(None, timer);
        let _ = UnhookWindowsHookEx(hook);
        vitals::hook_uninstalled();
    }

    Ok(())
}

fn with_handlers(action: impl FnOnce(&mut Handlers)) {
    HANDLERS.with(|handlers| {
        // The hook can be re-entered while a handler runs; the event is dropped
        // rather than waited for.
        if let Ok(mut handlers) = handlers.try_borrow_mut() {
            if let Some(handlers) = handlers.as_mut() {
                action(handlers);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recover_after_missed_motion_or_sleep_without_churning_on_normal_motion() {
        let tick = Duration::from_secs(1);
        assert!(needs_refresh(false, true, tick, tick));
        assert!(needs_refresh(true, false, Duration::ZERO, tick * 8));
        assert!(!needs_refresh(true, true, Duration::ZERO, tick));
        assert!(!needs_refresh(false, false, tick, tick));
        assert!(needs_refresh(false, false, tick * 5, tick));
    }
}
