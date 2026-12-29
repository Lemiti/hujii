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
