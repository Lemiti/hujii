//! The background loop. It does nothing until this computer has been enrolled
//! from the setup screen, and the tray icon is visible whenever it runs.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use active_win_pos_rs::{get_active_window, ActiveWindow};
use chrono::Utc;
use reqwest::{Client, StatusCode};
use serde::Serialize;
use serde_json::json;
use tokio::time::sleep;

use crate::{activity, block, cache, commands, config, device, screenshot};

#[derive(Clone, Serialize, Default)]
pub struct Status {
    pub enrolled: bool,
    /// "monitoring" | "offline" | "paused" | "removed" | ""
    pub state: String,
    pub server: String,
    pub last_sync: Option<String>,
    pub queued: usize,
    /// Version waiting to be installed, if the admin has published one.
    pub update: Option<String>,
}

pub static STATUS: Mutex<Status> = Mutex::new(Status {
    enrolled: false,
    state: String::new(),
    server: String::new(),
    last_sync: None,
    queued: 0,
    update: None,
});

fn update(change: impl FnOnce(&mut Status)) {
    change(&mut STATUS.lock().unwrap());
}

/// Never closed by a block rule: closing these would break the computer, or
/// this program.
const PROTECTED: &[&str] = &[
    "explorer", "client", "hujii", "hujii agent", "taskmgr", "winlogon", "csrss", "lockapp",
    "searchhost", "startmenuexperiencehost", "shellexperiencehost",
];

/// The program's file name without its extension, in lower case.
fn program_name(window: &ActiveWindow) -> String {
    window
        .process_path
        .file_stem()
        .map(|name| name.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

fn is_protected(window: &ActiveWindow) -> bool {
    let stem = program_name(window);
    window.process_id == std::process::id() as u64 || PROTECTED.contains(&stem.as_str())
}

fn kill_process(process_id: u64) {
    let pid = process_id.to_string();
    #[cfg(target_os = "windows")]
    let result = {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("taskkill")
            .args(["/F", "/PID", &pid])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
    };
    #[cfg(not(target_os = "windows"))]
    let result = std::process::Command::new("kill").args(["-9", &pid]).status();
    if let Err(e) = result {
        eprintln!("[block] Could not close process {pid}: {e}");
    }
}

fn saved_blocklist() -> Vec<String> {
    cache::get_kv("blocklist")
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

async fn refresh_blocklist(client: &Client, token: &str) -> Option<Vec<String>> {
    let response = client
        .get(format!("{}/api/v1/device/blocklist", config::backend_url()))
        .bearer_auth(token)
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None; // keep the last known list
    }
    let list: Vec<String> = response.json().await.ok()?;
    let _ = cache::set_kv("blocklist", &serde_json::to_string(&list).ok()?);
    Some(list)
}

/// Closes the tab or program in the focused window if a rule matches it. The
/// screenshot is taken first, so it shows what was blocked, and uploaded last,
/// so a slow connection does not leave the page open.
async fn enforce(client: &Client, token: &str, blocklist: &[String], window: &ActiveWindow) {
    let Some(action) = block::action(blocklist, &window.title, &window.app_name, &program_name(window)) else {
        return;
    };
    let shot = screenshot::capture_primary_screen_png();
    match action {
        block::Action::CloseApp => kill_process(window.process_id),
        // Keys go to whatever has focus, so make sure it is still that page.
        block::Action::CloseTab => {
            if !get_active_window().is_ok_and(|now| now.process_id == window.process_id && now.title == window.title) {
                return;
            }
            block::close_tab();
        }
    }
    let sent = match shot {
        Ok(png) => screenshot::report(client, token, png, "blocklist").await,
        Err(e) => Err(e),
    };
    if let Err(e) = sent {
        eprintln!("[screenshot] {e}");
    }
}

async fn capture(client: &Client, token: &str, trigger: &str) {
    if let Err(e) = screenshot::capture_and_report(client, token, trigger).await {
        eprintln!("[screenshot] {e}");
    }
}

/// Sends queued app records, oldest first. Rows are deleted only once the
/// server has accepted them.
async fn flush(client: &Client, token: &str) {
    let Ok(logs) = cache::get_all_logs() else { return };
    let mut sent = 0;
    for chunk in logs.chunks(config::MAX_TELEMETRY_BATCH) {
        let payload = json!({
            "logs": chunk.iter().map(|log| json!({
                "window_title": log.window_title,
                "executable_name": log.executable_name,
                "recorded_at": log.recorded_at,
            })).collect::<Vec<_>>()
        });
        let accepted = client
            .post(format!("{}/api/v1/device/telemetry", config::backend_url()))
            .bearer_auth(token)
            .json(&payload)
            .send()
            .await
            .is_ok_and(|response| response.status().is_success());
        if !accepted {
            break;
        }
        let ids: Vec<i64> = chunk.iter().map(|log| log.id).collect();
        let _ = cache::delete_logs(&ids);
        sent += chunk.len();
    }
    update(|status| status.queued = logs.len() - sent);
}

/// Checks in with the server and works out whether we may keep reporting.
async fn check_in(client: &Client, token: &str) -> &'static str {
    let response = client
        .post(format!("{}/api/v1/device/heartbeat", config::backend_url()))
        .bearer_auth(token)
        .header("x-agent-version", env!("CARGO_PKG_VERSION"))
        .send()
        .await;
    match response {
        Ok(r) if r.status().is_success() => "monitoring",
        Ok(r) if r.status() == StatusCode::UNAUTHORIZED => "removed",
        Ok(r) if r.status() == StatusCode::FORBIDDEN => "paused",
        _ => "offline",
    }
}

struct Timer {
    every: Duration,
    next: Instant,
}

impl Timer {
    fn new(every_secs: u64, first_after_secs: u64) -> Self {
        Timer { every: Duration::from_secs(every_secs), next: Instant::now() + Duration::from_secs(first_after_secs) }
    }
    fn due(&mut self) -> bool {
        let due = Instant::now() >= self.next;
        if due {
            self.next = Instant::now() + self.every;
        }
        due
    }
}

pub async fn run() {
    let client = Client::builder().timeout(Duration::from_secs(30)).build().unwrap_or_default();
    let mut listening = false;

    loop {
        let Some(token) = device::token() else {
            update(|status| status.enrolled = false);
            sleep(Duration::from_secs(1)).await;
            continue;
        };
        update(|status| {
            status.enrolled = true;
            status.server = config::backend_url();
        });
        if !listening {
            // Input counting starts only after the person has agreed.
            activity::start_listener();
            listening = true;
        }
        session(&client, &token).await;
    }
}

/// Runs until this enrollment ends.
async fn session(client: &Client, token: &str) {
    let mut commands_timer = Timer::new(config::COMMAND_POLL_SECS, 0);
    let mut blocklist_timer = Timer::new(config::BLOCKLIST_REFRESH_SECS, 0);
    let mut app_timer = Timer::new(config::APP_SAMPLE_SECS, 3);
    let mut activity_timer = Timer::new(config::ACTIVITY_SAMPLE_SECS, config::ACTIVITY_SAMPLE_SECS);
    let mut shot_timer = Timer::new(config::SCREENSHOT_SECS, config::FIRST_SCREENSHOT_SECS);
    let mut blocklist = saved_blocklist();
    let mut state = "offline";

    loop {
        if commands_timer.due() {
            state = check_in(client, token).await;
            update(|status| {
                status.state = state.to_string();
                if state == "monitoring" {
                    status.last_sync = Some(Utc::now().to_rfc3339());
                }
            });
            if state == "removed" {
                device::forget();
                update(|status| status.enrolled = false);
                return;
            }
            if state == "monitoring" && commands::screenshot_requested(client, token).await {
                capture(client, token, "on_demand").await;
            }
        }

        // A suspended company collects and blocks nothing.
        if state != "paused" {
            if blocklist_timer.due() {
                if let Some(list) = refresh_blocklist(client, token).await {
                    blocklist = list;
                }
            }

            let window = get_active_window().ok();

            if let Some(window) = window.as_ref().filter(|window| !is_protected(window)) {
                enforce(client, token, &blocklist, window).await;
            }

            let idle = activity::idle_seconds() >= config::IDLE_AFTER_SECS;

            if app_timer.due() && !idle {
                if let Some(window) = &window {
                    if let Err(e) = cache::insert_log(&window.title, &window.app_name, &Utc::now().to_rfc3339()) {
                        eprintln!("[telemetry] Could not queue record: {e}");
                    }
                    flush(client, token).await;
                }
            }

            if activity_timer.due() {
                let sample = activity::sample(config::ACTIVITY_SAMPLE_SECS as i64, config::IDLE_AFTER_SECS);
                let _ = client
                    .post(format!("{}/api/v1/device/activity", config::backend_url()))
                    .bearer_auth(token)
                    .json(&json!({
                        "sampled_at": Utc::now().to_rfc3339(),
                        "active_seconds": sample.active_seconds,
                        "idle_seconds": sample.idle_seconds,
                        "keystroke_count": sample.keystroke_count,
                        "click_count": sample.click_count,
                    }))
                    .send()
                    .await;
            }

            if shot_timer.due() && !idle && state == "monitoring" {
                capture(client, token, "interval").await;
            }
        }

        sleep(Duration::from_secs(config::BLOCK_CHECK_SECS)).await;
    }
}
