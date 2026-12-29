//! Captures the primary screen and uploads it straight to Cloudinary using
//! a short-lived signature from the backend, then records the resulting
//! URL. The backend never sees the image bytes, keeping its own bandwidth
//! and CPU low (see docs/06-database-neon.md for why that matters).

use chrono::Utc;
use reqwest::Client;
use screenshots::Screen;
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use crate::config;

#[derive(Deserialize)]
struct UploadSignature {
    cloud_name: String,
    api_key: String,
    timestamp: i64,
    signature: String,
    folder: String,
}

#[derive(Deserialize)]
struct CloudinaryUploadResponse {
    secure_url: String,
    public_id: String,
}

/// `trigger` is one of "interval", "on_demand" or "blocklist".
pub async fn capture_and_report(client: &Client, device_token: &str, trigger: &str) -> Result<(), String> {
    report(client, device_token, capture_primary_screen_png()?, trigger).await
}

/// Uploads an image already captured with `capture_primary_screen_png`.
pub async fn report(client: &Client, device_token: &str, png_bytes: Vec<u8>, trigger: &str) -> Result<(), String> {
    let sig = fetch_upload_signature(client, device_token).await?;
    if sig.cloud_name.is_empty() {
        return upload_to_server(client, device_token, png_bytes, trigger).await;
    }
    let (url, public_id) = upload_to_cloudinary(client, &sig, png_bytes).await?;
    record_screenshot(client, device_token, &url, &public_id, trigger).await
}

async fn upload_to_server(client: &Client, device_token: &str, png: Vec<u8>, trigger: &str) -> Result<(), String> {
    let taken_at = Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
    let response = client
        .post(format!(
            "{}/api/v1/device/screenshots/upload?trigger={trigger}&taken_at={taken_at}",
            config::backend_url()
        ))
        .bearer_auth(device_token)
        .header("Content-Type", "image/png")
        .body(png)
        .send()
        .await
        .map_err(|e| format!("Screenshot upload failed: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Server rejected the screenshot: {}", response.status()));
    }
    Ok(())
}

pub fn capture_primary_screen_png() -> Result<Vec<u8>, String> {
    let screens = Screen::all().map_err(|e| format!("Could not list screens: {e}"))?;
    let screen = screens.first().ok_or("No screen found")?;
    let image = screen.capture().map_err(|e| format!("Screen capture failed: {e}"))?;

    // `Image::save` writes a PNG to disk; going through a temp file avoids
    // depending on an in-memory PNG encoder being present in every build
    // of the `screenshots` crate.
    let temp_path = std::env::temp_dir().join(format!("hujii-shot-{}.png", Uuid::new_v4()));
    image.save(&temp_path).map_err(|e| format!("Could not save screenshot: {e}"))?;
    let bytes = std::fs::read(&temp_path).map_err(|e| format!("Could not read screenshot file: {e}"))?;
    let _ = std::fs::remove_file(&temp_path);
    Ok(bytes)
}

async fn fetch_upload_signature(client: &Client, device_token: &str) -> Result<UploadSignature, String> {
    let resp = client
        .get(format!("{}/api/v1/device/screenshot-upload-signature", config::backend_url()))
        .bearer_auth(device_token)
        .send()
        .await
        .map_err(|e| format!("Could not reach server for upload signature: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Server rejected signature request: {}", resp.status()));
    }
    resp.json().await.map_err(|e| format!("Bad signature response: {e}"))
}

async fn upload_to_cloudinary(
    client: &Client,
    sig: &UploadSignature,
    png_bytes: Vec<u8>,
) -> Result<(String, String), String> {
    let form = reqwest::multipart::Form::new()
        .text("api_key", sig.api_key.clone())
        .text("timestamp", sig.timestamp.to_string())
        .text("signature", sig.signature.clone())
        .text("folder", sig.folder.clone())
        .part("file", reqwest::multipart::Part::bytes(png_bytes).file_name("screenshot.png"));

    let url = format!("https://api.cloudinary.com/v1_1/{}/image/upload", sig.cloud_name);
    let resp = client
        .post(url)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Cloudinary upload failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Cloudinary rejected the upload: {}", resp.status()));
    }
    let body: CloudinaryUploadResponse =
        resp.json().await.map_err(|e| format!("Bad Cloudinary response: {e}"))?;
    Ok((body.secure_url, body.public_id))
}

async fn record_screenshot(
    client: &Client,
    device_token: &str,
    url: &str,
    public_id: &str,
    trigger: &str,
) -> Result<(), String> {
    let resp = client
        .post(format!("{}/api/v1/device/screenshots", config::backend_url()))
        .bearer_auth(device_token)
        .json(&json!({
            "cloudinary_public_id": public_id,
            "url": url,
            "trigger": trigger,
            "taken_at": Utc::now().to_rfc3339(),
        }))
        .send()
        .await
        .map_err(|e| format!("Could not record screenshot: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Server rejected screenshot record: {}", resp.status()));
    }
    Ok(())
}
