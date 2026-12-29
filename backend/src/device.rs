//! Endpoints the agent itself calls, authenticated by a per-device bearer
//! token (not the admin JWT). Issued once at enrollment.

use axum::{
    async_trait,
    extract::{FromRef, FromRequestParts, Path, State},
    http::{request::Parts, HeaderMap},
    routing::{get, post},
    Json, Router, RequestPartsExt,
};
use axum_extra::headers::{authorization::Bearer, Authorization};
use axum_extra::TypedHeader;
use chrono::{DateTime, Utc};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::QueryBuilder;
use uuid::Uuid;

use crate::cloudinary;
use crate::error::AppError;
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/enroll", post(enroll))
        .route("/heartbeat", post(heartbeat))
        .route("/telemetry", post(telemetry))
        .route("/activity", post(activity))
        .route("/blocklist", get(blocklist))
        .route("/commands", get(list_commands))
        .route("/commands/:id/complete", post(complete_command))
        .route("/screenshot-upload-signature", get(screenshot_upload_signature))
        .route("/screenshots", post(record_screenshot))
}

fn hash_token(token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(token.as_bytes());
    hex::encode(hasher.finalize())
}

fn generate_token() -> String {
    let mut rng = rand::thread_rng();
    let bytes: [u8; 32] = rng.gen();
    hex::encode(bytes)
}

/// Extractor: resolves the bearer token to an enrolled, non-revoked device,
/// and stamps `last_seen` on every authenticated request.
pub struct DeviceAuth {
    pub device_id: Uuid,
    pub company_id: Uuid,
}

#[async_trait]
impl<S> FromRequestParts<S> for DeviceAuth
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let app_state = AppState::from_ref(state);
        let TypedHeader(Authorization(bearer)) = parts
            .extract::<TypedHeader<Authorization<Bearer>>>()
            .await
            .map_err(|_| AppError::Unauthorized("Missing device token".to_string()))?;
        let token_hash = hash_token(bearer.token());

        let row = sqlx::query_as::<_, (Uuid, Uuid, String)>(
            "UPDATE devices d SET last_seen = NOW() FROM companies c
             WHERE d.device_token_hash = $1 AND d.status = 'active' AND c.id = d.company_id
             RETURNING d.id, d.company_id, c.status",
        )
        .bind(&token_hash)
        .fetch_optional(&app_state.pool)
        .await?
        .ok_or_else(|| AppError::Unauthorized("Device not recognised or revoked".to_string()))?;
        if row.2 == "suspended" {
            return Err(AppError::Forbidden("This company is suspended".to_string()));
        }

        Ok(DeviceAuth { device_id: row.0, company_id: row.1 })
    }
}

// ── Enrollment ───────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct EnrollRequest {
    token: String,
    hostname: Option<String>,
    os: Option<String>,
}

#[derive(Serialize)]
struct EnrollResponse {
    device_token: String,
}

async fn enroll(
    State(state): State<AppState>,
    Json(payload): Json<EnrollRequest>,
) -> Result<Json<EnrollResponse>, AppError> {
    let mut tx = state.pool.begin().await?;

    let row = sqlx::query_as::<_, (Uuid, Uuid)>(
        "SELECT company_id, employee_id FROM enrollment_tokens
         WHERE token = $1 AND used_at IS NULL AND expires_at > NOW()
         FOR UPDATE",
    )
    .bind(&payload.token)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::BadRequest("That code has expired or was already used.".to_string()))?;
    let (company_id, employee_id) = row;

    // Checked again here: several codes may have been issued before the plan filled up.
    crate::plans::check_computer_limit(&state.pool, company_id, employee_id).await?;

    let device_token = generate_token();
    let token_hash = hash_token(&device_token);

    sqlx::query(
        "INSERT INTO devices (company_id, employee_id, device_token_hash, hostname, os, last_seen)
         VALUES ($1, $2, $3, $4, $5, NOW())",
    )
    .bind(company_id)
    .bind(employee_id)
    .bind(&token_hash)
    .bind(&payload.hostname)
    .bind(&payload.os)
    .execute(&mut *tx)
    .await?;

    sqlx::query("UPDATE enrollment_tokens SET used_at = NOW() WHERE token = $1")
        .bind(&payload.token)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    Ok(Json(EnrollResponse { device_token }))
}

// ── Heartbeat ────────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct HeartbeatResponse {
    status: &'static str,
    server_time: DateTime<Utc>,
}

async fn heartbeat(
    device: DeviceAuth,
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Json<HeartbeatResponse> {
    // DeviceAuth already stamped last_seen. The version is only for the admin's
    // rollout view, so failing to save it must not fail the heartbeat.
    if let Some(version) = headers.get("x-agent-version").and_then(|value| value.to_str().ok()) {
        let _ = sqlx::query("UPDATE devices SET agent_version = $1 WHERE id = $2 AND agent_version IS DISTINCT FROM $1")
            .bind(version)
            .bind(device.device_id)
            .execute(&state.pool)
            .await;
    }
    Json(HeartbeatResponse { status: "acknowledged", server_time: Utc::now() })
}

// ── Telemetry ────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct TelemetryItem {
    window_title: String,
    executable_name: String,
    recorded_at: DateTime<Utc>,
}

#[derive(Deserialize)]
struct TelemetryRequest {
    logs: Vec<TelemetryItem>,
}

#[derive(Serialize)]
struct TelemetryResponse {
    ingested: usize,
}

/// Cap matches the agent's own batch-chunking size (see client/src-tauri),
/// keeping the fix for v1's unconditional-413-on-large-backlog bug in one
/// place instead of relying only on the global body-size limit.
const MAX_TELEMETRY_BATCH: usize = 500;

async fn telemetry(
    device: DeviceAuth,
    State(state): State<AppState>,
    Json(payload): Json<TelemetryRequest>,
) -> Result<Json<TelemetryResponse>, AppError> {
    if payload.logs.is_empty() {
        return Ok(Json(TelemetryResponse { ingested: 0 }));
    }
    if payload.logs.len() > MAX_TELEMETRY_BATCH {
        return Err(AppError::PayloadTooLarge(format!(
            "Batch too large: send at most {MAX_TELEMETRY_BATCH} records per request."
        )));
    }

    let count = payload.logs.len();
    let mut qb: QueryBuilder<'_, sqlx::Postgres> =
        QueryBuilder::new("INSERT INTO telemetry_logs (device_id, window_title, executable_name, recorded_at) ");
    qb.push_values(&payload.logs, |mut b, log| {
        b.push_bind(device.device_id)
            .push_bind(&log.window_title)
            .push_bind(&log.executable_name)
            .push_bind(log.recorded_at);
    });
    qb.build().execute(&state.pool).await?;

    Ok(Json(TelemetryResponse { ingested: count }))
}

// ── Activity (idle/active + keystroke/click counts, never content) ──────────

#[derive(Deserialize)]
struct ActivityRequest {
    sampled_at: DateTime<Utc>,
    active_seconds: i32,
    idle_seconds: i32,
    keystroke_count: i32,
    click_count: i32,
}

async fn activity(
    device: DeviceAuth,
    State(state): State<AppState>,
    Json(payload): Json<ActivityRequest>,
) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO activity_samples
            (device_id, sampled_at, active_seconds, idle_seconds, keystroke_count, click_count)
         VALUES ($1, $2, $3, $4, $5, $6)",
    )
    .bind(device.device_id)
    .bind(payload.sampled_at)
    .bind(payload.active_seconds)
    .bind(payload.idle_seconds)
    .bind(payload.keystroke_count)
    .bind(payload.click_count)
    .execute(&state.pool)
    .await?;
    Ok(())
}

// ── Blocklist ────────────────────────────────────────────────────────────────

async fn blocklist(
    device: DeviceAuth,
    State(state): State<AppState>,
) -> Result<Json<Vec<String>>, AppError> {
    let patterns = sqlx::query_scalar::<_, String>(
        "SELECT pattern FROM global_blocklist WHERE company_id = $1 AND is_active = true",
    )
    .bind(device.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(patterns))
}

// ── Commands (admin -> agent, e.g. "take a screenshot now") ──────────────────

#[derive(Serialize, sqlx::FromRow)]
struct CommandRow {
    id: Uuid,
    #[sqlx(rename = "type")]
    kind: String,
}

async fn list_commands(
    device: DeviceAuth,
    State(state): State<AppState>,
) -> Result<Json<Vec<CommandRow>>, AppError> {
    let commands = sqlx::query_as::<_, CommandRow>(
        "SELECT id, type FROM commands WHERE device_id = $1 AND status = 'pending' ORDER BY created_at",
    )
    .bind(device.device_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(commands))
}

async fn complete_command(
    device: DeviceAuth,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE commands SET status = 'done', completed_at = NOW() WHERE id = $1 AND device_id = $2",
    )
    .bind(id)
    .bind(device.device_id)
    .execute(&state.pool)
    .await?;
    Ok(())
}

// ── Screenshots (agent uploads straight to Cloudinary, then records it) ─────

#[derive(Serialize)]
struct UploadSignatureResponse {
    cloud_name: String,
    api_key: String,
    timestamp: i64,
    signature: String,
    folder: String,
}

async fn screenshot_upload_signature(
    device: DeviceAuth,
    State(state): State<AppState>,
) -> Result<Json<UploadSignatureResponse>, AppError> {
    let folder = format!("hujii/{}/{}", device.company_id, device.device_id);
    let timestamp = Utc::now().timestamp();
    let signature = cloudinary::sign_upload(&state.config.cloudinary_api_secret, &folder, timestamp);

    Ok(Json(UploadSignatureResponse {
        cloud_name: state.config.cloudinary_cloud_name.clone(),
        api_key: state.config.cloudinary_api_key.clone(),
        timestamp,
        signature,
        folder,
    }))
}

#[derive(Deserialize)]
struct RecordScreenshotRequest {
    cloudinary_public_id: String,
    url: String,
    trigger: String, // interval | on_demand | blocklist
    taken_at: DateTime<Utc>,
}

async fn record_screenshot(
    device: DeviceAuth,
    State(state): State<AppState>,
    Json(payload): Json<RecordScreenshotRequest>,
) -> Result<(), AppError> {
    if !["interval", "on_demand", "blocklist"].contains(&payload.trigger.as_str()) {
        return Err(AppError::BadRequest("Invalid trigger".to_string()));
    }
    sqlx::query(
        "INSERT INTO screenshots (device_id, cloudinary_public_id, url, trigger, taken_at)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(device.device_id)
    .bind(&payload.cloudinary_public_id)
    .bind(&payload.url)
    .bind(&payload.trigger)
    .bind(payload.taken_at)
    .execute(&state.pool)
    .await?;
    Ok(())
}
