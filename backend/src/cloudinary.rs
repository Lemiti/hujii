//! Signs direct-upload requests so the agent can send screenshot bytes
//! straight to Cloudinary without routing them through the backend.
//! See <https://cloudinary.com/documentation/signatures>.

use sha1::{Digest, Sha1};

/// Cloudinary's signature is `sha1(sorted "key=value" params joined by "&" + api_secret)`,
/// hex-encoded. Only the params actually sent with the upload (other than
/// `file`, `cloud_name`, `resource_type`, `api_key` and `signature` itself)
/// are included.
pub fn sign_upload(api_secret: &str, folder: &str, timestamp: i64) -> String {
    let to_sign = format!("folder={folder}&timestamp={timestamp}{api_secret}");
    let mut hasher = Sha1::new();
    hasher.update(to_sign.as_bytes());
    hex::encode(hasher.finalize())
}


/// Deletes an image and asks the CDN to drop its cached copies.
pub async fn destroy(config: &crate::config::Config, public_id: &str) -> bool {
    if config.cloudinary_cloud_name.is_empty() {
        return false;
    }
    let timestamp = chrono::Utc::now().timestamp().to_string();
    let to_sign = format!(
        "invalidate=true&public_id={public_id}&timestamp={timestamp}{}",
        config.cloudinary_api_secret
    );
    let signature = hex::encode(<sha1::Sha1 as sha1::Digest>::digest(to_sign.as_bytes()));
    let url = format!("https://api.cloudinary.com/v1_1/{}/image/destroy", config.cloudinary_cloud_name);
    let sent = reqwest::Client::new()
        .post(url)
        .form(&[
            ("public_id", public_id),
            ("invalidate", "true"),
            ("timestamp", timestamp.as_str()),
            ("api_key", config.cloudinary_api_key.as_str()),
            ("signature", signature.as_str()),
        ])
        .send()
        .await;
    match sent {
        Ok(response) if response.status().is_success() => response
            .json::<serde_json::Value>()
            .await
            .is_ok_and(|body| body["result"] == "ok" || body["result"] == "not found"),
        _ => false,
    }
}