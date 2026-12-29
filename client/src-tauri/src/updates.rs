//! Asks the server whether the platform admin has published a newer version,
//! and prompts the person at this computer to install it. Downloads are only
//! accepted if they are signed with the key named in `tauri.conf.json`.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::AppHandle;
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::time::{sleep, timeout};

use crate::{config, device, monitor};

static PENDING: Mutex<Option<Update>> = Mutex::new(None);

async fn check(app: &AppHandle) -> Result<Option<Update>, String> {
    let url = format!("{}/api/v1/agent/update", config::backend_url());
    let updater = app
        .updater_builder()
        .endpoints(vec![url.parse().map_err(|_| "Bad server address".to_string())?])
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?;
    timeout(Duration::from_secs(30), updater.check())
        .await
        .map_err(|_| "Timed out".to_string())?
        .map_err(|e| e.to_string())
}

pub async fn run(app: AppHandle) {
    let mut prompted: Option<(String, Instant)> = None;
    loop {
        // The server address is only known once this computer is enrolled.
        if device::token().is_none() {
            sleep(Duration::from_secs(5)).await;
            continue;
        }
        match check(&app).await {
            Ok(found) => {
                let version = found.as_ref().map(|update| update.version.clone());
                *PENDING.lock().unwrap() = found;
                monitor::STATUS.lock().unwrap().update = version.clone();
                if let Some(version) = version {
                    // Ask once per version, then remind now and then.
                    let due = prompted.as_ref().is_none_or(|(asked, at)| {
                        *asked != version || at.elapsed().as_secs() >= config::UPDATE_REMIND_SECS
                    });
                    if due {
                        crate::show_window(&app);
                        prompted = Some((version, Instant::now()));
                    }
                }
            }
            // Keep any update already found; the server may just be unreachable.
            Err(e) => eprintln!("[update] {e}"),
        }
        sleep(Duration::from_secs(config::UPDATE_CHECK_SECS)).await;
    }
}

/// Downloads, verifies and installs the pending update, then restarts.
pub async fn install(app: AppHandle) -> Result<(), String> {
    let update = PENDING.lock().unwrap().clone().ok_or("There is no update to install.")?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| format!("The update could not be installed: {e}"))?;
    // On Windows the installer closes this process itself and starts the new one.
    app.restart();
}
