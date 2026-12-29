//! Read models and settings the dashboard needs: overview, people, reports,
//! account settings and productivity categories. Like `company.rs`, every
//! query is scoped to the company in the admin's session.

use axum::{
    extract::{Path, Query, State},
    routing::{delete, get, patch, post},
    Json, Router,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{self, CompanyAdmin};
use crate::error::AppError;
use crate::state::AppState;

/// The agent records the foreground app once per this many seconds while the
/// person is active (see client/src-tauri/src/config.rs).
const APP_SAMPLE_SECONDS: i64 = 30;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/me", get(me))
        .route("/settings", patch(update_settings))
        .route("/password", post(change_password))
        .route("/people", get(people))
        .route("/overview", get(overview))
        .route("/reports", get(reports))
        .route("/categories", get(list_categories).post(set_category))
        .route("/categories/:id", delete(delete_category))
}

// ── Account ──────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct Me {
    email: String,
    role: String,
    company_name: String,
    company_slug: String,
    company_status: String,
}

async fn me(admin: CompanyAdmin, State(state): State<AppState>) -> Result<Json<Me>, AppError> {
    let row = sqlx::query_as::<_, Me>(
        "SELECT a.email, a.role, c.name AS company_name, c.slug AS company_slug, c.status AS company_status
         FROM company_admins a JOIN companies c ON c.id = a.company_id
         WHERE a.id = $1 AND c.id = $2",
    )
    .bind(admin.admin_id)
    .bind(admin.company_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::Unauthorized("Account no longer exists".to_string()))?;
    Ok(Json(row))
}

#[derive(Deserialize)]
struct SettingsRequest {
    company_name: String,
}

async fn update_settings(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<SettingsRequest>,
) -> Result<(), AppError> {
    let name = payload.company_name.trim();
    if name.is_empty() {
        return Err(AppError::BadRequest("Company name cannot be empty.".to_string()));
    }
    sqlx::query("UPDATE companies SET name = $1 WHERE id = $2")
        .bind(name)
        .bind(admin.company_id)
        .execute(&state.pool)
        .await?;
    Ok(())
}

#[derive(Deserialize)]
struct PasswordRequest {
    current_password: String,
    new_password: String,
}

async fn change_password(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<PasswordRequest>,
) -> Result<(), AppError> {
    if payload.new_password.len() < 8 {
        return Err(AppError::BadRequest("Password must be at least 8 characters.".to_string()));
    }
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM company_admins WHERE id = $1")
        .bind(admin.admin_id)
        .fetch_one(&state.pool)
        .await?;
    if !auth::verify_password(&payload.current_password, &hash) {
        return Err(AppError::BadRequest("Current password is incorrect.".to_string()));
    }
    sqlx::query("UPDATE company_admins SET password_hash = $1 WHERE id = $2")
        .bind(auth::hash_password(&payload.new_password)?)
        .bind(admin.admin_id)
        .execute(&state.pool)
        .await?;
    Ok(())
}

// ── People ───────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct Person {
    id: Uuid,
    name: String,
    email: Option<String>,
    status: String,
    device_id: Option<Uuid>,
    hostname: Option<String>,
    os: Option<String>,
    last_seen: Option<DateTime<Utc>>,
    current_app: Option<String>,
    idle: bool,
}

/// One row per employee, with their most recently enrolled active computer.
async fn people(admin: CompanyAdmin, State(state): State<AppState>) -> Result<Json<Vec<Person>>, AppError> {
    let rows = sqlx::query_as::<_, Person>(
        "SELECT e.id, e.name, e.email, e.status,
                d.id AS device_id, d.hostname, d.os, d.last_seen,
                t.executable_name AS current_app,
                COALESCE(a.active_seconds = 0, false) AS idle
         FROM employees e
         LEFT JOIN LATERAL (
             SELECT * FROM devices WHERE employee_id = e.id AND status = 'active'
             ORDER BY enrolled_at DESC LIMIT 1
         ) d ON true
         LEFT JOIN LATERAL (
             SELECT executable_name FROM telemetry_logs WHERE device_id = d.id
             ORDER BY recorded_at DESC LIMIT 1
         ) t ON true
         LEFT JOIN LATERAL (
             SELECT active_seconds FROM activity_samples WHERE device_id = d.id
             ORDER BY sampled_at DESC LIMIT 1
         ) a ON true
         WHERE e.company_id = $1 AND e.status = 'active'
         ORDER BY e.name",
    )
    .bind(admin.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

// ── Overview ─────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct SinceQuery {
    /// Start of "today" in the viewer's own time zone.
    since: DateTime<Utc>,
}

#[derive(Serialize, sqlx::FromRow)]
struct Counts {
    people: i64,
    computers: i64,
    online: i64,
    offline_over_day: i64,
    blocked_today: i64,
    active_rules: i64,
}

#[derive(Serialize, sqlx::FromRow)]
struct HourBucket {
    hour: DateTime<Utc>,
    computers: i64,
}

#[derive(Serialize, sqlx::FromRow)]
struct AppUsage {
    app: String,
    seconds: i64,
    classification: String,
}

#[derive(Serialize)]
struct Overview {
    counts: Counts,
    hours: Vec<HourBucket>,
    apps: Vec<AppUsage>,
}

async fn top_apps(
    state: &AppState,
    company_id: Uuid,
    from: DateTime<Utc>,
    to: DateTime<Utc>,
    employee_id: Option<Uuid>,
) -> Result<Vec<AppUsage>, AppError> {
    // One row per app and category, so a YouTube tab counts against the
    // browser it was in. A company's own rules come first, then specific
    // productive or unproductive rules ahead of neutral ones.
    let rows = sqlx::query_as::<_, AppUsage>(
        "SELECT t.executable_name AS app, COUNT(*) * $5 AS seconds,
                COALESCE(r.classification, 'neutral')::text AS classification
         FROM telemetry_logs t
         JOIN devices d ON d.id = t.device_id
         LEFT JOIN LATERAL (
             SELECT classification FROM productivity_rules r
             WHERE (r.company_id = $1 OR r.company_id IS NULL)
               AND POSITION(LOWER(r.pattern) IN LOWER(t.executable_name || ' ' || t.window_title)) > 0
             ORDER BY (r.company_id IS NULL), (r.classification = 'neutral'), LENGTH(r.pattern) DESC LIMIT 1
         ) r ON true
         WHERE d.company_id = $1 AND t.recorded_at >= $2 AND t.recorded_at < $3
           AND ($4::uuid IS NULL OR d.employee_id = $4)
         GROUP BY t.executable_name, 3
         ORDER BY seconds DESC LIMIT 100",
    )
    .bind(company_id)
    .bind(from)
    .bind(to)
    .bind(employee_id)
    .bind(APP_SAMPLE_SECONDS)
    .fetch_all(&state.pool)
    .await?;
    Ok(rows)
}

async fn overview(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Query(query): Query<SinceQuery>,
) -> Result<Json<Overview>, AppError> {
    let counts = sqlx::query_as::<_, Counts>(
        "SELECT
           (SELECT COUNT(*) FROM employees WHERE company_id = $1 AND status = 'active') AS people,
           (SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active') AS computers,
           (SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active'
              AND last_seen > NOW() - INTERVAL '60 seconds') AS online,
           (SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active'
              AND COALESCE(last_seen, enrolled_at) < NOW() - INTERVAL '24 hours') AS offline_over_day,
           (SELECT COUNT(*) FROM screenshots s JOIN devices d ON d.id = s.device_id
              WHERE d.company_id = $1 AND s.trigger = 'blocklist' AND s.taken_at >= $2) AS blocked_today,
           (SELECT COUNT(*) FROM global_blocklist WHERE company_id = $1 AND is_active) AS active_rules",
    )
    .bind(admin.company_id)
    .bind(query.since)
    .fetch_one(&state.pool)
    .await?;

    let hours = sqlx::query_as::<_, HourBucket>(
        "SELECT date_trunc('hour', a.sampled_at) AS hour, COUNT(DISTINCT a.device_id) AS computers
         FROM activity_samples a JOIN devices d ON d.id = a.device_id
         WHERE d.company_id = $1 AND a.sampled_at >= $2 AND a.active_seconds > 0
         GROUP BY 1 ORDER BY 1",
    )
    .bind(admin.company_id)
    .bind(query.since)
    .fetch_all(&state.pool)
    .await?;

    let apps = top_apps(&state, admin.company_id, query.since, Utc::now(), None).await?;

    Ok(Json(Overview { counts, hours, apps }))
}

// ── Reports ──────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct ReportQuery {
    from: DateTime<Utc>,
    to: DateTime<Utc>,
    employee_id: Option<Uuid>,
    /// Minutes east of UTC, so days are cut at the viewer's midnight.
    #[serde(default)]
    tz_offset: i32,
}

#[derive(Serialize, sqlx::FromRow)]
struct DayTotal {
    day: NaiveDate,
    active_seconds: i64,
    idle_seconds: i64,
}

#[derive(Serialize, sqlx::FromRow)]
struct PersonTotal {
    id: Uuid,
    name: String,
    active_seconds: i64,
    idle_seconds: i64,
    keystrokes: i64,
    clicks: i64,
    screenshots: i64,
    block_events: i64,
}

#[derive(Serialize)]
struct Report {
    days: Vec<DayTotal>,
    people: Vec<PersonTotal>,
    apps: Vec<AppUsage>,
}

async fn reports(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Query(query): Query<ReportQuery>,
) -> Result<Json<Report>, AppError> {
    crate::plans::history_from(&state.pool, admin.company_id, Some(query.from)).await?;
    let days = sqlx::query_as::<_, DayTotal>(
        "SELECT ((a.sampled_at AT TIME ZONE 'UTC') + make_interval(mins => $5))::date AS day,
                COALESCE(SUM(a.active_seconds), 0) AS active_seconds,
                COALESCE(SUM(a.idle_seconds), 0) AS idle_seconds
         FROM activity_samples a JOIN devices d ON d.id = a.device_id
         WHERE d.company_id = $1 AND a.sampled_at >= $2 AND a.sampled_at < $3
           AND ($4::uuid IS NULL OR d.employee_id = $4)
         GROUP BY 1 ORDER BY 1",
    )
    .bind(admin.company_id)
    .bind(query.from)
    .bind(query.to)
    .bind(query.employee_id)
    .bind(query.tz_offset)
    .fetch_all(&state.pool)
    .await?;

    let people = sqlx::query_as::<_, PersonTotal>(
        "SELECT e.id, e.name,
                COALESCE(a.active, 0) AS active_seconds, COALESCE(a.idle, 0) AS idle_seconds,
                COALESCE(a.keys, 0) AS keystrokes, COALESCE(a.clicks, 0) AS clicks,
                COALESCE(s.shots, 0) AS screenshots, COALESCE(s.blocks, 0) AS block_events
         FROM employees e
         LEFT JOIN LATERAL (
             SELECT SUM(x.active_seconds) AS active, SUM(x.idle_seconds) AS idle,
                    SUM(x.keystroke_count) AS keys, SUM(x.click_count) AS clicks
             FROM activity_samples x JOIN devices d ON d.id = x.device_id
             WHERE d.employee_id = e.id AND x.sampled_at >= $2 AND x.sampled_at < $3
         ) a ON true
         LEFT JOIN LATERAL (
             SELECT COUNT(*) AS shots, COUNT(*) FILTER (WHERE y.trigger = 'blocklist') AS blocks
             FROM screenshots y JOIN devices d ON d.id = y.device_id
             WHERE d.employee_id = e.id AND y.taken_at >= $2 AND y.taken_at < $3
         ) s ON true
         WHERE e.company_id = $1 AND e.status = 'active' AND ($4::uuid IS NULL OR e.id = $4)
         ORDER BY active_seconds DESC, e.name",
    )
    .bind(admin.company_id)
    .bind(query.from)
    .bind(query.to)
    .bind(query.employee_id)
    .fetch_all(&state.pool)
    .await?;

    let apps = top_apps(&state, admin.company_id, query.from, query.to, query.employee_id).await?;

    Ok(Json(Report { days, people, apps }))
}

// ── Productivity categories ──────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct Category {
    id: Uuid,
    pattern: String,
    classification: String,
    is_default: bool,
}

async fn list_categories(
    admin: CompanyAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<Category>>, AppError> {
    let rows = sqlx::query_as::<_, Category>(
        "SELECT DISTINCT ON (LOWER(pattern)) id, pattern, classification, company_id IS NULL AS is_default
         FROM productivity_rules WHERE company_id = $1 OR company_id IS NULL
         ORDER BY LOWER(pattern), (company_id IS NULL)",
    )
    .bind(admin.company_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct CategoryRequest {
    pattern: String,
    classification: String,
}

async fn set_category(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<CategoryRequest>,
) -> Result<(), AppError> {
    let pattern = payload.pattern.trim().to_lowercase();
    if pattern.len() < 3 {
        return Err(AppError::BadRequest("Use at least 3 characters.".to_string()));
    }
    if !["productive", "neutral", "unproductive"].contains(&payload.classification.as_str()) {
        return Err(AppError::BadRequest("Unknown category.".to_string()));
    }
    let mut tx = state.pool.begin().await?;
    sqlx::query("DELETE FROM productivity_rules WHERE company_id = $1 AND LOWER(pattern) = $2")
        .bind(admin.company_id)
        .bind(&pattern)
        .execute(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO productivity_rules (company_id, pattern, classification) VALUES ($1, $2, $3)")
        .bind(admin.company_id)
        .bind(&pattern)
        .bind(&payload.classification)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

async fn delete_category(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    sqlx::query("DELETE FROM productivity_rules WHERE id = $1 AND company_id = $2")
        .bind(id)
        .bind(admin.company_id)
        .execute(&state.pool)
        .await?;
    Ok(())
}
