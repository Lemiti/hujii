use reqwest::Client;
use serde::Deserialize;
use serde_json::json;

use crate::cache;

#[derive(Deserialize)]
struct EnrollResponse {
    device_token: String,
}

#[derive(Deserialize)]
struct ErrorBody {
    message: String,
}

pub fn token() -> Option<String> {
    cache::get_kv("device_token")
}

/// Links this computer to an employee using the one-time code from the
/// dashboard. Only ever called from the setup screen, after consent.
pub async fn enroll(client: &Client, server: &str, code: &str) -> Result<(), String> {
    let response = client
        .post(format!("{server}/api/v1/device/enroll"))
        .json(&json!({ "token": code, "hostname": hostname(), "os": std::env::consts::OS }))
        .send()
        .await
        .map_err(|_| format!("Can't reach {server}. Check the address and that you are on the same network."))?;

    if !response.status().is_success() {
        let status = response.status();
        let message = response.json::<ErrorBody>().await.map(|body| body.message);
        return Err(message.unwrap_or_else(|_| format!("The server refused the code ({status}).")));
    }

    let body: EnrollResponse = response.json().await.map_err(|_| "Unexpected reply from the server.".to_string())?;
    let save = |key: &str, value: &str| cache::set_kv(key, value).map_err(|e| format!("Could not save settings: {e}"));
    save("server_url", server)?;
    save("device_token", &body.device_token)
}

/// Forgets the enrollment, for example after the dashboard revokes it.
pub fn forget() {
    let _ = cache::delete_kv("device_token");
    let _ = cache::delete_kv("blocklist");
    let _ = cache::clear_logs();
}

fn hostname() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "unknown-host".to_string())
}
