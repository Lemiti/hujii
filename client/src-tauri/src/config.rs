use crate::cache;

/// The server address is entered on the setup screen and remembered, so one
/// installer works for any deployment.
pub fn backend_url() -> String {
    cache::get_kv("server_url").unwrap_or_else(|| "http://localhost:8080".to_string())
}

/// Timings, in seconds.
pub const BLOCK_CHECK_SECS: u64 = 2;
pub const COMMAND_POLL_SECS: u64 = 10;
/// The backend counts each app record as this much time.
pub const APP_SAMPLE_SECS: u64 = 30;
pub const ACTIVITY_SAMPLE_SECS: u64 = 60;
pub const BLOCKLIST_REFRESH_SECS: u64 = 30;
pub const SCREENSHOT_SECS: u64 = 300;
pub const FIRST_SCREENSHOT_SECS: u64 = 20;
pub const IDLE_AFTER_SECS: i64 = 120;
pub const UPDATE_CHECK_SECS: u64 = 60;
/// How often the window reappears while an update is waiting.
pub const UPDATE_REMIND_SECS: u64 = 4 * 60 * 60;
pub const MAX_TELEMETRY_BATCH: usize = 500; // must match the backend
