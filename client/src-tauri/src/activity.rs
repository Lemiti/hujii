//! Counts keystrokes and clicks, and tracks idle time, for the productivity
//! score. Deliberately counts only — it never records which keys were
//! pressed or where clicks landed, per the "activity counts, not content"
//! decision in docs/05-roadmap.md.

use once_cell::sync::Lazy;
use rdev::{listen, EventType};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

/// Set while the agent presses keys itself.
pub static IGNORE_INPUT: AtomicBool = AtomicBool::new(false);

static KEYSTROKE_COUNT: AtomicU64 = AtomicU64::new(0);
static CLICK_COUNT: AtomicU64 = AtomicU64::new(0);
static LAST_EVENT_EPOCH_MS: Lazy<AtomicI64> = Lazy::new(|| AtomicI64::new(now_epoch_ms()));

fn now_epoch_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// Starts the global input listener on its own OS thread. `rdev::listen`
/// blocks, so it cannot run on the async runtime.
pub fn start_listener() {
    std::thread::spawn(|| {
        let callback = |event: rdev::Event| {
            if IGNORE_INPUT.load(Ordering::SeqCst) {
                return;
            }
            LAST_EVENT_EPOCH_MS.store(now_epoch_ms(), Ordering::Relaxed);
            match event.event_type {
                EventType::KeyPress(_) => {
                    KEYSTROKE_COUNT.fetch_add(1, Ordering::Relaxed);
                }
                EventType::ButtonPress(_) => {
                    CLICK_COUNT.fetch_add(1, Ordering::Relaxed);
                }
                _ => {}
            }
        };
        if let Err(e) = listen(callback) {
            eprintln!("[activity] Could not start input listener: {:?}", e);
        }
    });
}

/// A sample since the last call: active/idle seconds for the elapsed
/// window, and the keystroke/click counts accumulated since the last
/// sample (counters are reset after reading).
pub struct ActivitySample {
    pub active_seconds: i32,
    pub idle_seconds: i32,
    pub keystroke_count: i32,
    pub click_count: i32,
}

/// `elapsed_seconds` is the length of the tick this sample covers (normally
/// `config::POLL_INTERVAL_SECS`). The whole tick counts as idle once no
/// input has been seen for `idle_threshold_secs`; otherwise it counts as
/// active. This is intentionally simple — not a per-second breakdown.
pub fn idle_seconds() -> i64 {
    (now_epoch_ms() - LAST_EVENT_EPOCH_MS.load(Ordering::Relaxed)) / 1000
}

pub fn sample(elapsed_seconds: i64, idle_threshold_secs: i64) -> ActivitySample {
    let last_event = LAST_EVENT_EPOCH_MS.load(Ordering::Relaxed);
    let idle_for_secs = (now_epoch_ms() - last_event) / 1000;

    let (active_seconds, idle_seconds) = if idle_for_secs >= idle_threshold_secs {
        (0, elapsed_seconds as i32)
    } else {
        (elapsed_seconds as i32, 0)
    };

    ActivitySample {
        active_seconds,
        idle_seconds,
        keystroke_count: KEYSTROKE_COUNT.swap(0, Ordering::Relaxed) as i32,
        click_count: CLICK_COUNT.swap(0, Ordering::Relaxed) as i32,
    }
}
