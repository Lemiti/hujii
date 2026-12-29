//! Endpoints the dashboard calls on behalf of a logged-in company admin.
//! Every query is scoped to `CompanyAdmin::company_id` from the JWT, so one
//! company can never see or touch another's data.

use axum::{
    extract::{Path, Query, State},
    routing::{delete, get, patch, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::auth::CompanyAdmin;
use crate::error::AppError;
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/employees", get(list_employees).post(create_employee))
        .route("/employees/:id", patch(rename_employee).delete(remove_employee))
        .route("/employees/:id/enrollment-token", post(create_enrollment_token))
        .route("/devices", get(list_devices))
        .route("/devices/:id/revoke", post(revoke_device))
        .route("/blocklist", get(list_blocklist).post(add_blocklist_entry))
        .route("/blocklist/:id", delete(delete_blocklist_entry).patch(toggle_blocklist_entry))
        .route("/telemetry", get(list_telemetry))
        .route("/screenshots", get(list_screenshots))
        .route("/devices/:id/capture-now", post(request_screenshot))
        .route("/productivity/:employee_id", get(productivity_summary))
}

// ── Employees ────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct EmployeeRow {
    id: Uuid,
    name: String,
    email: Option<String>,
    status: String,
    created_at: DateTime<Utc>,
}

async fn list_employees(
    admin: CompanyAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<EmployeeRow>>, AppError> {
    let rows = sqlx::query_as::<_, EmployeeRow>(
        "SELECT id, name, email, status, created_at FROM employees
         WHERE company_id = $1 ORDER BY created_at DESC",
    )
    .bind(admin.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct CreateEmployeeRequest {
    name: String,
    email: Option<String>,
}

async fn create_employee(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<CreateEmployeeRequest>,
) -> Result<Json<EmployeeRow>, AppError> {
    let name = payload.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::BadRequest("Name cannot be empty.".to_string()));
    }
    let row = sqlx::query_as::<_, EmployeeRow>(
        "INSERT INTO employees (company_id, name, email) VALUES ($1, $2, $3)
         RETURNING id, name, email, status, created_at",
    )
    .bind(admin.company_id)
    .bind(&name)
    .bind(&payload.email)
    .fetch_one(&state.pool)
    .await?;
    Ok(Json(row))
}

async fn rename_employee(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<CreateEmployeeRequest>,
) -> Result<(), AppError> {
    let name = payload.name.trim();
    if name.is_empty() {
        return Err(AppError::BadRequest("Name cannot be empty.".to_string()));
    }
    let result = sqlx::query(
        "UPDATE employees SET name = $1, email = COALESCE($2, email) WHERE id = $3 AND company_id = $4",
    )
    .bind(name)
    .bind(&payload.email)
    .bind(id)
    .bind(admin.company_id)
    .execute(&state.pool)
    .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Employee not found".to_string()));
    }
    Ok(())
}

/// Hides the person and stops their computers from reporting. History is kept.
async fn remove_employee(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    let mut tx = state.pool.begin().await?;
    let result = sqlx::query("UPDATE employees SET status = 'removed' WHERE id = $1 AND company_id = $2")
        .bind(id)
        .bind(admin.company_id)
        .execute(&mut *tx)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Employee not found".to_string()));
    }
    sqlx::query("UPDATE devices SET status = 'revoked' WHERE employee_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE enrollment_tokens SET expires_at = NOW() WHERE employee_id = $1 AND used_at IS NULL")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

#[derive(Deserialize)]
struct ToggleRequest {
    is_active: bool,
}

async fn toggle_blocklist_entry(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<ToggleRequest>,
) -> Result<(), AppError> {
    let result = sqlx::query("UPDATE global_blocklist SET is_active = $1 WHERE id = $2 AND company_id = $3")
        .bind(payload.is_active)
        .bind(id)
        .bind(admin.company_id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Entry not found".to_string()));
    }
    Ok(())
}

#[derive(Deserialize)]
struct FeedQuery {
    employee_id: Option<Uuid>,
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
    q: Option<String>,
    trigger: Option<String>,
}

// ── Enrollment ───────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct EnrollmentTokenResponse {
    code: String,
    expires_at: DateTime<Utc>,
}

/// Generates a short, human-typeable one-time code (e.g. "K7F2-9QXM") valid
/// for 15 minutes, used once by the agent's silent installer to link a
/// specific computer to this employee record.
async fn create_enrollment_token(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(employee_id): Path<Uuid>,
) -> Result<Json<EnrollmentTokenResponse>, AppError> {
    let owns: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM employees WHERE id = $1 AND company_id = $2)",
    )
    .bind(employee_id)
    .bind(admin.company_id)
    .fetch_one(&state.pool)
    .await?;
    if !owns {
        return Err(AppError::NotFound("Employee not found".to_string()));
    }

    crate::plans::check_computer_limit(&state.pool, admin.company_id, employee_id).await?;
    let code = generate_code();

    // The database sets and checks the expiry, so the server's own clock
    // being wrong cannot make a fresh code look expired.
    let expires_at: DateTime<Utc> = sqlx::query_scalar(
        "INSERT INTO enrollment_tokens (company_id, employee_id, token, expires_at)
         VALUES ($1, $2, $3, NOW() + INTERVAL '15 minutes')
         RETURNING expires_at",
    )
    .bind(admin.company_id)
    .bind(employee_id)
    .bind(&code)
    .fetch_one(&state.pool)
    .await?;

    Ok(Json(EnrollmentTokenResponse { code, expires_at }))
}

fn generate_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
    let mut rng = rand::thread_rng();
    let part: String = (0..8).map(|_| ALPHABET[rng.gen_range(0..ALPHABET.len())] as char).collect();
    format!("{}-{}", &part[..4], &part[4..])
}

// ── Devices ──────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct DeviceRow {
    id: Uuid,
    employee_id: Uuid,
    employee_name: String,
    hostname: Option<String>,
    os: Option<String>,
    status: String,
    enrolled_at: DateTime<Utc>,
    last_seen: Option<DateTime<Utc>>,
}

async fn list_devices(
    admin: CompanyAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<DeviceRow>>, AppError> {
    let rows = sqlx::query_as::<_, DeviceRow>(
        "SELECT d.id, d.employee_id, e.name AS employee_name, d.hostname, d.os,
                d.status, d.enrolled_at, d.last_seen
         FROM devices d JOIN employees e ON e.id = d.employee_id
         WHERE d.company_id = $1 ORDER BY d.enrolled_at DESC",
    )
    .bind(admin.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

async fn revoke_device(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    let result = sqlx::query(
        "UPDATE devices SET status = 'revoked' WHERE id = $1 AND company_id = $2",
    )
    .bind(id)
    .bind(admin.company_id)
    .execute(&state.pool)
    .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Device not found".to_string()));
    }
    Ok(())
}

// ── Blocklist (per company) ──────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct BlocklistEntry {
    id: Uuid,
    pattern: String,
    is_active: bool,
    created_at: Option<DateTime<Utc>>,
}

async fn list_blocklist(
    admin: CompanyAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<BlocklistEntry>>, AppError> {
    let rows = sqlx::query_as::<_, BlocklistEntry>(
        "SELECT id, pattern, is_active, created_at FROM global_blocklist
         WHERE company_id = $1 ORDER BY created_at DESC",
    )
    .bind(admin.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct AddBlocklistRequest {
    pattern: String,
}

async fn add_blocklist_entry(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<AddBlocklistRequest>,
) -> Result<Json<BlocklistEntry>, AppError> {
    let pattern = payload.pattern.trim().to_lowercase();
    if pattern.is_empty() {
        return Err(AppError::BadRequest("Pattern cannot be empty".to_string()));
    }
    if pattern.len() < 3 {
        return Err(AppError::BadRequest(
            "Pattern must be at least 3 characters to avoid matching unrelated apps.".to_string(),
        ));
    }
    let plan = crate::plans::for_company(&state.pool, admin.company_id).await?;
    crate::plans::require(plan.custom_rules, "Adding your own block rules")?;
    let row = sqlx::query_as::<_, BlocklistEntry>(
        "INSERT INTO global_blocklist (company_id, pattern) VALUES ($1, $2)
         ON CONFLICT (company_id, pattern) DO UPDATE SET is_active = true
         RETURNING id, pattern, is_active, created_at",
    )
    .bind(admin.company_id)
    .bind(&pattern)
    .fetch_one(&state.pool)
    .await?;
    Ok(Json(row))
}

async fn delete_blocklist_entry(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    let plan = crate::plans::for_company(&state.pool, admin.company_id).await?;
    crate::plans::require(plan.custom_rules, "Removing block rules (you can still pause them)")?;
    let result = sqlx::query("DELETE FROM global_blocklist WHERE id = $1 AND company_id = $2")
        .bind(id)
        .bind(admin.company_id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Entry not found".to_string()));
    }
    Ok(())
}

// ── Telemetry ────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct TelemetryRow {
    id: i64,
    device_id: Uuid,
    employee_name: String,
    window_title: String,
    executable_name: String,
    recorded_at: DateTime<Utc>,
}

async fn list_telemetry(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Query(query): Query<FeedQuery>,
) -> Result<Json<Vec<TelemetryRow>>, AppError> {
    let from = crate::plans::history_from(&state.pool, admin.company_id, query.from).await?;
    let rows = sqlx::query_as::<_, TelemetryRow>(
        "SELECT t.id, t.device_id, e.name AS employee_name, t.window_title, t.executable_name, t.recorded_at
         FROM telemetry_logs t
         JOIN devices d ON d.id = t.device_id
         JOIN employees e ON e.id = d.employee_id
         WHERE d.company_id = $1
           AND ($2::uuid IS NULL OR e.id = $2)
           AND ($3::timestamptz IS NULL OR t.recorded_at >= $3)
           AND ($4::timestamptz IS NULL OR t.recorded_at < $4)
           AND ($5::text IS NULL OR POSITION(LOWER($5) IN LOWER(t.executable_name || ' ' || t.window_title)) > 0)
         ORDER BY t.recorded_at DESC
         LIMIT 500",
    )
    .bind(admin.company_id)
    .bind(query.employee_id)
    .bind(from)
    .bind(query.to)
    .bind(query.q.filter(|q| !q.trim().is_empty()))
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

// ── Screenshots ──────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct ScreenshotRow {
    id: Uuid,
    device_id: Uuid,
    employee_name: String,
    hostname: Option<String>,
    /// Empty when the image is stored on this server (see media.rs).
    url: String,
    trigger: String,
    taken_at: DateTime<Utc>,
}

async fn list_screenshots(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Query(query): Query<FeedQuery>,
) -> Result<Json<Vec<ScreenshotRow>>, AppError> {
    let kept = crate::plans::for_retention(&state.pool, admin.company_id).await?;
    let rows = sqlx::query_as::<_, ScreenshotRow>(
        "SELECT s.id, s.device_id, e.name AS employee_name, d.hostname, s.url, s.trigger, s.taken_at
         FROM screenshots s
         JOIN devices d ON d.id = s.device_id
         JOIN employees e ON e.id = d.employee_id
         WHERE d.company_id = $1
           AND ($2::uuid IS NULL OR e.id = $2)
           AND ($3::timestamptz IS NULL OR s.taken_at >= $3)
           AND ($4::timestamptz IS NULL OR s.taken_at < $4)
           AND ($5::text IS NULL OR s.trigger = $5)
           AND s.uploaded_at > NOW() - make_interval(hours => CASE WHEN s.trigger = 'blocklist' THEN $6 ELSE $7 END)
         ORDER BY s.taken_at DESC
         LIMIT 120",
    )
    .bind(admin.company_id)
    .bind(query.employee_id)
    .bind(query.from)
    .bind(query.to)
    .bind(query.trigger)
    .bind(kept.blocked_retention_hours)
    .bind(kept.retention_hours)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

async fn request_screenshot(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(device_id): Path<Uuid>,
) -> Result<(), AppError> {
    let owns: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM devices WHERE id = $1 AND company_id = $2)",
    )
    .bind(device_id)
    .bind(admin.company_id)
    .fetch_one(&state.pool)
    .await?;
    if !owns {
        return Err(AppError::NotFound("Device not found".to_string()));
    }
    let plan = crate::plans::for_company(&state.pool, admin.company_id).await?;
    crate::plans::require(plan.on_demand, "Taking a screenshot on demand")?;
    sqlx::query("INSERT INTO commands (device_id, type) VALUES ($1, 'take_screenshot')")
        .bind(device_id)
        .execute(&state.pool)
        .await?;
    Ok(())
}

// ── Productivity ─────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct ProductivitySummary {
    date: String,
    active_seconds: i64,
    idle_seconds: i64,
    score_percent: i32,
}

/// Score = active time as a percentage of active+idle time sampled today.
/// A simple, explainable starting point; category-weighted scoring (using
/// `productivity_rules`) can layer on top once there's real usage data to
/// tune it against.
async fn productivity_summary(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(employee_id): Path<Uuid>,
) -> Result<Json<ProductivitySummary>, AppError> {
    let row = sqlx::query(
        "SELECT COALESCE(SUM(a.active_seconds), 0) AS active, COALESCE(SUM(a.idle_seconds), 0) AS idle
         FROM activity_samples a
         JOIN devices d ON d.id = a.device_id
         JOIN employees e ON e.id = d.employee_id
         WHERE e.id = $1 AND d.company_id = $2 AND a.sampled_at > date_trunc('day', NOW())",
    )
    .bind(employee_id)
    .bind(admin.company_id)
    .fetch_one(&state.pool)
    .await?;

    let active: i64 = row.try_get("active")?;
    let idle: i64 = row.try_get("idle")?;
    let total = active + idle;
    let score_percent = if total > 0 { ((active as f64 / total as f64) * 100.0).round() as i32 } else { 0 };

    Ok(Json(ProductivitySummary {
        date: Utc::now().format("%Y-%m-%d").to_string(),
        active_seconds: active,
        idle_seconds: idle,
        score_percent,
    }))
}
