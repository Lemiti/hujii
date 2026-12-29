//! Screenshot storage on the backend's own disk, used when Cloudinary is not
//! configured so the whole flow can be run locally. Images are only served to
//! a signed-in admin of the company that owns them.

use std::path::PathBuf;

use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, State},
    http::header,
    response::IntoResponse,
    routing::{get, post},
    Router,
};
use chrono::{DateTime, Utc};
use serde::Deserialize;
use uuid::Uuid;

use crate::auth::CompanyAdmin;
use crate::device::DeviceAuth;
use crate::error::AppError;
use crate::state::AppState;

const MAX_IMAGE_BYTES: usize = 15 * 1024 * 1024;
const LOCAL_PREFIX: &str = "local/";

pub fn device_router() -> Router<AppState> {
    Router::new()
        .route("/screenshots/upload", post(upload))
        .layer(DefaultBodyLimit::max(MAX_IMAGE_BYTES))
}

pub fn company_router() -> Router<AppState> {
    Router::new().route("/screenshots/:id/image", get(image))
}

/// Removes screenshots a deleted company had on this server's disk.
pub async fn remove_company_files(company_id: Uuid) {
    let _ = tokio::fs::remove_dir_all(root().join(company_id.to_string())).await;
}

/// Permanently removes a stored screenshot. False means "try again later".
pub async fn delete_image(config: &crate::config::Config, public_id: &str) -> bool {
    if let Some(relative) = public_id.strip_prefix(LOCAL_PREFIX) {
        return match tokio::fs::remove_file(root().join(relative)).await {
            Ok(()) => true,
            Err(error) => error.kind() == std::io::ErrorKind::NotFound,
        };
    }
    crate::cloudinary::destroy(config, public_id).await
}

fn root() -> PathBuf {
    PathBuf::from(std::env::var("UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string()))
}

#[derive(Deserialize)]
struct UploadQuery {
    trigger: String,
    taken_at: DateTime<Utc>,
}

async fn upload(
    device: DeviceAuth,
    State(state): State<AppState>,
    Query(query): Query<UploadQuery>,
    body: Bytes,
) -> Result<(), AppError> {
    if !["interval", "on_demand", "blocklist"].contains(&query.trigger.as_str()) {
        return Err(AppError::BadRequest("Invalid trigger".to_string()));
    }
    if !body.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err(AppError::BadRequest("Screenshot must be a PNG".to_string()));
    }

    // Both path parts come from the authenticated device, never from input.
    let relative = format!("{}/{}.png", device.company_id, Uuid::new_v4());
    let path = root().join(&relative);
    let save = async {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        tokio::fs::write(&path, &body).await
    };
    save.await.map_err(|e| AppError::Internal(format!("Could not store screenshot: {e}")))?;

    let public_id = format!("{LOCAL_PREFIX}{relative}");
    sqlx::query(
        "INSERT INTO screenshots (device_id, cloudinary_public_id, url, trigger, taken_at)
         VALUES ($1, $2, '', $3, $4)",
    )
    .bind(device.device_id)
    .bind(&public_id)
    .bind(&query.trigger)
    .bind(query.taken_at)
    .execute(&state.pool)
    .await?;
    Ok(())
}

async fn image(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<impl IntoResponse, AppError> {
    let public_id: String = sqlx::query_scalar(
        "SELECT s.cloudinary_public_id FROM screenshots s JOIN devices d ON d.id = s.device_id
         WHERE s.id = $1 AND d.company_id = $2",
    )
    .bind(id)
    .bind(admin.company_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Screenshot not found".to_string()))?;

    let relative = public_id
        .strip_prefix(LOCAL_PREFIX)
        .ok_or_else(|| AppError::NotFound("Screenshot is not stored here".to_string()))?;
    let bytes = tokio::fs::read(root().join(relative))
        .await
        .map_err(|_| AppError::NotFound("Screenshot file is missing".to_string()))?;

    Ok((
        [(header::CONTENT_TYPE, "image/png"), (header::CACHE_CONTROL, "private, max-age=3600")],
        bytes,
    ))
}
