use reqwest::Client;
use serde::Deserialize;

use crate::config;

#[derive(Deserialize)]
struct CommandRow {
    id: String,
    kind: String,
}

/// Picks up admin requests and marks them done. Returns true if a screenshot
/// was asked for.
pub async fn screenshot_requested(client: &Client, device_token: &str) -> bool {
    let response = client
        .get(format!("{}/api/v1/device/commands", config::backend_url()))
        .bearer_auth(device_token)
        .send()
        .await;
    let Ok(response) = response else { return false };
    if !response.status().is_success() {
        return false;
    }
    let Ok(rows) = response.json::<Vec<CommandRow>>().await else { return false };

    let mut wanted = false;
    for row in rows {
        wanted |= row.kind == "take_screenshot";
        let _ = client
            .post(format!("{}/api/v1/device/commands/{}/complete", config::backend_url(), row.id))
            .bearer_auth(device_token)
            .send()
            .await;
    }
    wanted
}
