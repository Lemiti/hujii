mod activity;
mod cache;
mod commands;
mod config;
mod device;
mod block;
mod monitor;
mod screenshot;
mod updates;

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager, WindowEvent,
};

#[tauri::command]
fn status() -> monitor::Status {
    monitor::STATUS.lock().unwrap().clone()
}

#[tauri::command]
async fn enroll(server: String, code: String, accepted: bool) -> Result<(), String> {
    if !accepted {
        return Err("You need to agree before this computer can be enrolled.".to_string());
    }
    let mut server = server.trim().trim_end_matches('/').to_string();
    if server.is_empty() {
        return Err("Enter the server address.".to_string());
    }
    if !server.starts_with("http://") && !server.starts_with("https://") {
        server = format!("http://{server}");
    }
    device::enroll(&reqwest::Client::new(), &server, &code.trim().to_uppercase()).await
}

#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    updates::install(app).await
}

/// "Later" on the update prompt: back to the tray.
#[tauri::command]
fn hide_window(window: tauri::WebviewWindow) {
    let _ = window.hide();
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_window(app)))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![status, enroll, install_update, hide_window])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open Hujii", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit (stops monitoring)", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            let mut tray = TrayIconBuilder::new()
                .tooltip("Hujii is monitoring this work computer")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            tauri::async_runtime::spawn(monitor::run());
            tauri::async_runtime::spawn(updates::run(app.handle().clone()));
            Ok(())
        })
        // Closing the window keeps the agent in the tray.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
