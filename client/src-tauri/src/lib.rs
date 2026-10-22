pub mod cache;

use active_win_pos_rs::get_active_window;
use chrono::Utc;
use reqwest::Client;
use serde_json::json;
use std::process::Command;
use tokio::time::{sleep, Duration};

const TELEMETRY_ENDPOINT: &str = "http://localhost:8080/api/v1/telemetry";
const DEVICE_ID: &str = "machine-1";
const POLL_INTERVAL_SECS: u64 = 60;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

/// Helper function to fetch global blocklist patterns from backend.
async fn fetch_blocklist(client: &Client) -> Vec<String> {
    match client.get("http://localhost:8080/api/v1/blocklist").send().await {
        Ok(resp) if resp.status().is_success() => {
            resp.json::<Vec<String>>().await.unwrap_or_default()
        }
        Ok(resp) => {
            eprintln!("[guillotine] Server returned error fetching blocklist: {}", resp.status());
            Vec::new()
        }
        Err(e) => {
            eprintln!("[guillotine] Network error fetching blocklist: {}", e);
            Vec::new()
        }
    }
}

/// Helper function to terminate a process by PID.
fn kill_process(process_id: u64) {
    #[cfg(target_os = "windows")]
    {
        let res = Command::new("taskkill")
            .args(["/F", "/PID", &process_id.to_string()])
            .status();
        if let Err(e) = res {
            eprintln!("[guillotine] Failed to execute taskkill: {}", e);
        }
    }

    #[cfg(unix)]
    {
        let res = Command::new("kill")
            .args(["-9", &process_id.to_string()])
            .status();
        if let Err(e) = res {
            eprintln!("[guillotine] Failed to execute kill: {}", e);
        }
    }
}

/// Attempts to upload a batch of log entries to the backend.
/// Returns true if the upload succeeded.
async fn upload_batch(client: &Client, logs_payload: serde_json::Value) -> bool {
    match client.post(TELEMETRY_ENDPOINT).json(&logs_payload).send().await {
        Ok(resp) if resp.status().is_success() => true,
        Ok(resp) => {
            eprintln!("[telemetry] Server returned error: {}", resp.status());
            false
        }
        Err(e) => {
            eprintln!("[telemetry] Network error: {}", e);
            false
        }
    }
}

/// Background loop: runs every 60 seconds, captures the active window,
/// handles offline queuing and reconnection flush.
async fn telemetry_loop() {
    let client = Client::new();
    let device_id = "machine-1";

    // 1. Send an initial heartbeat on client startup to ensure registration in PostgreSQL
    let heartbeat_payload = serde_json::json!({
        "device_id": device_id,
        "name": "Employee Desktop 1"
    });

    if let Err(e) = client
        .post("http://localhost:8080/api/v1/heartbeat")
        .json(&heartbeat_payload)
        .send()
        .await
    {
        eprintln!("[heartbeat] Initial startup heartbeat failed: {}", e);
    } else {
        println!("[heartbeat] Device successfully registered with server.");
    }

    let mut blocklist_cache: Vec<String> = Vec::new();
    let mut iteration_count: u64 = 0;

    loop {
        // ── Blocklist Fetching & Cache Refresh ────────────────────────────────
        if iteration_count % 5 == 0 {
            blocklist_cache = fetch_blocklist(&client).await;
        }
        iteration_count += 1;

        // ── Reconnection Logic ────────────────────────────────────────────────
        // If there are cached offline logs, attempt to flush them first.
        if let Ok(cached) = cache::get_all_logs() {
            if !cached.is_empty() {
                println!("[telemetry] Flushing {} cached log(s) to server...", cached.len());

                let log_entries: Vec<serde_json::Value> = cached
                    .iter()
                    .map(|log| {
                        json!({
                            "window_title":    log.window_title,
                            "executable_name": log.executable_name,
                            "recorded_at":     log.recorded_at,
                        })
                    })
                    .collect();

                let payload = json!({
                    "device_id": DEVICE_ID,
                    "logs": log_entries,
                });

                if upload_batch(&client, payload).await {
                    println!("[telemetry] Flush succeeded — clearing local cache.");
                    let _ = cache::clear_logs();
                } else {
                    eprintln!("[telemetry] Flush failed — keeping cache, will retry next tick.");
                }
            }
        }

        // ── Capture Active Window ─────────────────────────────────────────────
        let recorded_at = Utc::now().to_rfc3339();

        let (window_title, executable_name, process_id) = match get_active_window() {
            Ok(win) => (win.title, win.app_name, win.process_id),
            Err(e) => {
                eprintln!("[telemetry] Could not get active window: {:?}", e);
                sleep(Duration::from_secs(POLL_INTERVAL_SECS)).await;
                continue;
            }
        };

        // ── The Intercept (Guillotine Enforcement) ─────────────────────────────
        let title_lower = window_title.to_lowercase();
        let app_lower = executable_name.to_lowercase();

        for pattern in &blocklist_cache {
            let pattern_lower = pattern.to_lowercase();
            if !pattern_lower.is_empty()
                && (title_lower.contains(&pattern_lower) || app_lower.contains(&pattern_lower))
            {
                println!(
                    "[guillotine] MATCH FOUND: {pattern}. Terminating process {process_id}..."
                );
                kill_process(process_id);
                break;
            }
        }

        // ── Build & Send Payload ──────────────────────────────────────────────
        let payload = json!({
            "device_id": DEVICE_ID,
            "logs": [{
                "window_title":    window_title,
                "executable_name": executable_name,
                "recorded_at":     recorded_at,
            }]
        });

        println!(
            "[telemetry] Sending: [{recorded_at}] {executable_name} — {window_title}",
            recorded_at     = recorded_at,
            executable_name = executable_name,
            window_title    = window_title,
        );

        // ── Network Logic ─────────────────────────────────────────────────────
        if upload_batch(&client, payload).await {
            // Upload succeeded; ensure any stale cache is wiped
            let _ = cache::clear_logs();
        } else {
            // Offline — persist to local SQLite cache
            eprintln!("[telemetry] Upload failed — saving to offline cache.");
            if let Err(e) = cache::insert_log(&window_title, &executable_name, &recorded_at) {
                eprintln!("[telemetry] Failed to write to cache: {}", e);
            }
        }

        sleep(Duration::from_secs(POLL_INTERVAL_SECS)).await;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![greet])
        .setup(|_app| {
            // Spawn the background telemetry task silently at app start.
            // Must use tauri::async_runtime::spawn — the setup hook is sync
            // and tokio::spawn panics here because the reactor isn't active yet.
            tauri::async_runtime::spawn(telemetry_loop());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
