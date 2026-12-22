use crate::platform::clipboard;
use serde::Serialize;
use std::{
    sync::Mutex,
    time::{Duration, Instant},
};
struct Session {
    generation: u64,
    active: bool,
    paused: bool,
    reset_sequence: bool,
    deadline: Option<Instant>,
    queue: Vec<String>,
    bytes: usize,
    reason: &'static str,
}
static SESSION: Mutex<Session> = Mutex::new(Session {
    generation: 0,
    active: false,
    paused: false,
    reset_sequence: false,
    deadline: None,
    queue: Vec::new(),
    bytes: 0,
    reason: "idle",
});
fn expire(state: &mut Session, now: Instant) {
    if state.active && state.deadline.is_some_and(|at| now >= at) {
        state.active = false;
        state.reason = "timeout";
    }
}
fn enqueue(state: &mut Session, text: String) -> bool {
    if state.queue.len() >= 100 || state.bytes + text.len() > 2 * 1024 * 1024 {
        state.active = false;
        state.reason = "capacity";
        return false;
    }
    state.bytes += text.len();
    state.queue.push(text);
    true
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    active: bool,
    paused: bool,
    remaining: u64,
    reason: String,
    texts: Vec<String>,
}
#[tauri::command]
pub fn capture_start(minutes: u64) -> Result<(), String> {
    if ![1, 5, 15].contains(&minutes) {
        return Err("Invalid collection duration".into());
    }
    let mut state = SESSION.lock().map_err(|_| "Collection unavailable")?;
    if state.active || !state.queue.is_empty() {
        return Err("Finish the existing collection first".into());
    }
    state.generation += 1;
    let generation = state.generation;
    state.active = true;
    state.paused = false;
    state.reset_sequence = false;
    state.reason = "active";
    state.deadline = Some(Instant::now() + Duration::from_secs(minutes * 60));
    let mut sequence = clipboard::sequence_number();
    drop(state);
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(250));
        let Ok(mut state) = SESSION.lock() else {
            break;
        };
        if state.generation != generation || !state.active {
            break;
        }
        expire(&mut state, Instant::now());
        if !state.active {
            break;
        }
        if state.reset_sequence {
            sequence = clipboard::sequence_number();
            state.reset_sequence = false;
            continue;
        }
        if state.paused {
            sequence = clipboard::sequence_number();
            continue;
        }
        // Keep the lock through this short read so pause/stop cannot race an append.
        let (next, text) = clipboard::collection_sample(sequence);
        sequence = next;
        if let Some(text) = text {
            if !enqueue(&mut state, text) {
                break;
            }
        }
    });
    Ok(())
}
#[tauri::command]
pub fn capture_pause(paused: bool) {
    if let Ok(mut state) = SESSION.lock() {
        if state.active {
            state.paused = paused;
            state.reset_sequence = true;
        }
    }
}
#[tauri::command]
pub fn capture_stop() {
    if let Ok(mut state) = SESSION.lock() {
        state.active = false;
        state.reason = "stopped";
    }
}
#[tauri::command]
pub fn capture_poll() -> Result<Status, String> {
    let mut state = SESSION.lock().map_err(|_| "Collection unavailable")?;
    expire(&mut state, Instant::now());
    let remaining = state
        .deadline
        .map(|at| at.saturating_duration_since(Instant::now()).as_secs())
        .unwrap_or(0);
    state.bytes = 0;
    Ok(Status {
        active: state.active,
        paused: state.paused,
        remaining,
        reason: state.reason.into(),
        texts: std::mem::take(&mut state.queue),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn session() -> Session {
        Session {
            generation: 1,
            active: true,
            paused: true,
            reset_sequence: false,
            deadline: Some(Instant::now()),
            queue: vec!["kept".into()],
            bytes: 4,
            reason: "active",
        }
    }
    #[test]
    fn paused_sessions_still_expire_without_losing_pending_text() {
        let mut state = session();
        expire(&mut state, Instant::now());
        assert!(!state.active);
        assert_eq!(state.reason, "timeout");
        assert_eq!(state.queue, vec!["kept"]);
    }
    #[test]
    fn full_buffer_stops_without_overwriting_accepted_text() {
        let mut state = session();
        state.bytes = 2 * 1024 * 1024;
        assert!(!enqueue(&mut state, "extra".into()));
        assert!(!state.active);
        assert_eq!(state.reason, "capacity");
        assert_eq!(state.queue.len(), 1);
        let mut state = session();
        state.queue = vec!["x".into(); 100];
        assert!(!enqueue(&mut state, "extra".into()));
        assert_eq!(state.queue.len(), 100);
    }
}
