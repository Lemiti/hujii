use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{self, SuperAdmin};
use crate::error::AppError;
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/login", post(login))
        .route("/companies", get(list_companies))
        .route("/companies/:id", get(get_company))
        .route("/companies/:id/suspend", post(suspend_company))
        .route("/companies/:id/reactivate", post(reactivate_company))
}

#[derive(Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

#[derive(Serialize)]
struct LoginResponse {
    token: String,
}

async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let row = sqlx::query_as::<_, (Uuid, String)>(
        "SELECT id, password_hash FROM super_admins WHERE email = $1",
    )
    .bind(&payload.email)
    .fetch_optional(&state.pool)
    .await?;

    let Some((id, password_hash)) = row else {
        return Err(AppError::Unauthorized("Email or password is incorrect.".to_string()));
    };
    if !auth::verify_password(&payload.password, &password_hash) {
        return Err(AppError::Unauthorized("Email or password is incorrect.".to_string()));
    }

    let token = auth::issue_super_admin_token(&state.config.jwt_secret, id)?;
    Ok(Json(LoginResponse { token }))
}

#[derive(Serialize, sqlx::FromRow)]
struct CompanyRow {
    id: Uuid,
    name: String,
    slug: String,
    status: String,
    created_at: DateTime<Utc>,
}

async fn list_companies(
    _admin: SuperAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<CompanySummary>>, AppError> {
    let companies = sqlx::query_as::<_, CompanySummary>(
        "SELECT c.id, c.name, c.slug, c.status, c.created_at,
                (SELECT COUNT(*) FROM employees e WHERE e.company_id = c.id AND e.status = 'active') AS employee_count,
                (SELECT COUNT(*) FROM devices d WHERE d.company_id = c.id AND d.status = 'active') AS device_count,
                (SELECT MAX(d.last_seen) FROM devices d WHERE d.company_id = c.id) AS last_activity,
                (SELECT s.plan FROM subscriptions s WHERE s.company_id = c.id AND s.status = 'active'
                 ORDER BY s.created_at DESC LIMIT 1) AS plan
         FROM companies c ORDER BY c.created_at DESC",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(companies))
}

#[derive(Serialize, sqlx::FromRow)]
struct CompanySummary {
    id: Uuid,
    name: String,
    slug: String,
    status: String,
    created_at: DateTime<Utc>,
    employee_count: i64,
    device_count: i64,
    last_activity: Option<DateTime<Utc>>,
    plan: Option<String>,
}

#[derive(Serialize)]
struct CompanyDetail {
    admins: Vec<String>,
    company: CompanyRow,
    admin_count: i64,
    employee_count: i64,
    device_count: i64,
    screenshot_count_this_month: i64,
}

async fn get_company(
    _admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<CompanyDetail>, AppError> {
    let company = sqlx::query_as::<_, CompanyRow>(
        "SELECT id, name, slug, status, created_at FROM companies WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Company not found".to_string()))?;

    let admin_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM company_admins WHERE company_id = $1")
        .bind(id)
        .fetch_one(&state.pool)
        .await?;
    let employee_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM employees WHERE company_id = $1")
        .bind(id)
        .fetch_one(&state.pool)
        .await?;
    let device_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM devices WHERE company_id = $1 AND status = 'active'",
    )
    .bind(id)
    .fetch_one(&state.pool)
    .await?;
    let screenshot_count_this_month: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM screenshots s
         JOIN devices d ON d.id = s.device_id
         WHERE d.company_id = $1 AND s.taken_at > date_trunc('month', NOW())",
    )
    .bind(id)
    .fetch_one(&state.pool)
    .await?;

    let admins: Vec<String> =
        sqlx::query_scalar("SELECT email FROM company_admins WHERE company_id = $1 ORDER BY created_at")
            .bind(id)
            .fetch_all(&state.pool)
            .await?;

    Ok(Json(CompanyDetail {
        admins,
        company,
        admin_count,
        employee_count,
        device_count,
        screenshot_count_this_month,
    }))
}

async fn suspend_company(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    sqlx::query("UPDATE companies SET status = 'suspended' WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    crate::platform::audit(&state, &admin, "company.suspend", &id.to_string()).await?;
    Ok(())
}

async fn reactivate_company(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    sqlx::query("UPDATE companies SET status = 'active' WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    crate::platform::audit(&state, &admin, "company.reactivate", &id.to_string()).await?;
    Ok(())
}
