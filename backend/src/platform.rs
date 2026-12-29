//! Platform administration: company management, legal pages, operator
//! details, other super-admins and an audit log. Legal pages and contact
//! details are also readable by anyone.

use axum::{
    extract::{Path, State},
    routing::{delete, get, patch, post, put},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{self, SuperAdmin};
use crate::company_auth;
use crate::error::AppError;
use crate::plans;
use crate::state::AppState;

pub fn public_router() -> Router<AppState> {
    Router::new().route("/legal/:slug", get(public_legal))
}

pub fn admin_router() -> Router<AppState> {
    Router::new()
        .route("/companies", post(create_company))
        .route("/companies/:id", patch(update_company).delete(delete_company))
        .route("/companies/:id/reset-password", post(reset_password))
        .route("/stats", get(stats))
        .route("/subscriptions", get(subscriptions))
        .route("/legal/:slug", get(raw_legal).put(save_legal))
        .route("/settings", get(settings).put(save_settings))
        .route("/admins", get(list_admins).post(add_admin))
        .route("/admins/:id", delete(remove_admin))
        .route("/password", post(change_password))
        .route("/pricing", put(save_pricing))
        .route("/audit", get(audit_entries))
}

pub async fn audit(state: &AppState, admin: &SuperAdmin, action: &str, target: &str) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO audit_log (actor_email, action, target)
         VALUES (COALESCE((SELECT email FROM super_admins WHERE id = $1), 'unknown'), $2, $3)",
    )
    .bind(admin.admin_id)
    .bind(action)
    .bind(target)
    .execute(&state.pool)
    .await?;
    Ok(())
}

async fn company_name(state: &AppState, id: Uuid) -> Result<String, AppError> {
    sqlx::query_scalar("SELECT name FROM companies WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Company not found".to_string()))
}

fn check_password(password: &str) -> Result<(), AppError> {
    if password.len() < 8 {
        return Err(AppError::BadRequest("Password must be at least 8 characters.".to_string()));
    }
    Ok(())
}

// ── Companies ────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct NewCompany {
    company_name: String,
    email: String,
    password: String,
}

#[derive(Serialize)]
struct Created {
    id: Uuid,
}

async fn create_company(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(payload): Json<NewCompany>,
) -> Result<Json<Created>, AppError> {
    let name = payload.company_name.trim();
    let email = payload.email.trim().to_lowercase();
    if name.is_empty() || !email.contains('@') {
        return Err(AppError::BadRequest("Enter a company name and a valid email.".to_string()));
    }
    check_password(&payload.password)?;
    let (id, _) = company_auth::create_company(&state, name, &email, &payload.password).await?;
    audit(&state, &admin, "company.create", name).await?;
    Ok(Json(Created { id }))
}

#[derive(Deserialize)]
struct CompanyChange {
    name: Option<String>,
    status: Option<String>,
    /// "none" ends the plan; otherwise one of the plan ids.
    plan: Option<String>,
}

async fn update_company(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(change): Json<CompanyChange>,
) -> Result<(), AppError> {
    let before = company_name(&state, id).await?;
    if let Some(status) = &change.status {
        if !["trial", "active", "suspended"].contains(&status.as_str()) {
            return Err(AppError::BadRequest("Unknown status.".to_string()));
        }
    }
    if let Some(plan) = &change.plan {
        if !["none", "starter", "business", "enterprise"].contains(&plan.as_str()) {
            return Err(AppError::BadRequest("Unknown plan.".to_string()));
        }
    }
    let name = change.name.as_deref().map(str::trim);
    if name == Some("") {
        return Err(AppError::BadRequest("Name cannot be empty.".to_string()));
    }

    let mut tx = state.pool.begin().await?;
    sqlx::query("UPDATE companies SET name = COALESCE($1, name), status = COALESCE($2, status) WHERE id = $3")
        .bind(name)
        .bind(&change.status)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    if let Some(plan) = &change.plan {
        sqlx::query("UPDATE subscriptions SET status = 'canceled' WHERE company_id = $1 AND status = 'active'")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        if plan != "none" {
            sqlx::query(
                "INSERT INTO subscriptions (company_id, provider, status, plan, current_period_end)
                 VALUES ($1, 'manual', 'active', $2, NOW() + INTERVAL '30 days')",
            )
            .bind(id)
            .bind(plan)
            .execute(&mut *tx)
            .await?;
        }
    }
    tx.commit().await?;

    audit(&state, &admin, "company.update", &before).await?;
    Ok(())
}

/// Erases the company, everything that hangs off it, and its screenshots.
async fn delete_company(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    let name = company_name(&state, id).await?;
    let images: Vec<String> = sqlx::query_scalar(
        "SELECT s.cloudinary_public_id FROM screenshots s JOIN devices d ON d.id = s.device_id
         WHERE d.company_id = $1 AND s.cloudinary_public_id NOT LIKE 'local/%'",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;

    sqlx::query("DELETE FROM companies WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;

    crate::media::remove_company_files(id).await;
    if !images.is_empty() {
        tokio::spawn(delete_cloud_images(state.clone(), images));
    }
    audit(&state, &admin, "company.delete", &name).await?;
    Ok(())
}

async fn delete_cloud_images(state: AppState, public_ids: Vec<String>) {
    for public_id in public_ids {
        if !crate::media::delete_image(&state.config, &public_id).await {
            tracing::warn!("could not delete screenshot {public_id}");
        }
    }
}

#[derive(Deserialize)]
struct PasswordReset {
    email: String,
    password: String,
}

async fn reset_password(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<PasswordReset>,
) -> Result<(), AppError> {
    check_password(&payload.password)?;
    let name = company_name(&state, id).await?;
    let done = sqlx::query("UPDATE company_admins SET password_hash = $1 WHERE company_id = $2 AND email = $3")
        .bind(auth::hash_password(&payload.password)?)
        .bind(id)
        .bind(&payload.email)
        .execute(&state.pool)
        .await?;
    if done.rows_affected() == 0 {
        return Err(AppError::NotFound("No such administrator in this company.".to_string()));
    }
    audit(&state, &admin, "company.reset_password", &format!("{name}: {}", payload.email)).await?;
    Ok(())
}

// ── Overview ─────────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct Stats {
    companies: i64,
    suspended: i64,
    people: i64,
    computers: i64,
    online: i64,
    screenshots_this_month: i64,
}

#[derive(Serialize, sqlx::FromRow)]
struct Signup {
    day: chrono::NaiveDate,
    companies: i64,
}

#[derive(Serialize)]
struct Services {
    database: bool,
    cloudinary: bool,
    chapa: bool,
    santimpay: bool,
}

#[derive(Serialize)]
struct PlatformStats {
    totals: Stats,
    signups: Vec<Signup>,
    services: Services,
}

async fn stats(_admin: SuperAdmin, State(state): State<AppState>) -> Result<Json<PlatformStats>, AppError> {
    let totals = sqlx::query_as::<_, Stats>(
        "SELECT (SELECT COUNT(*) FROM companies) AS companies,
                (SELECT COUNT(*) FROM companies WHERE status = 'suspended') AS suspended,
                (SELECT COUNT(*) FROM employees WHERE status = 'active') AS people,
                (SELECT COUNT(*) FROM devices WHERE status = 'active') AS computers,
                (SELECT COUNT(*) FROM devices WHERE status = 'active'
                   AND last_seen > NOW() - INTERVAL '60 seconds') AS online,
                (SELECT COUNT(*) FROM screenshots WHERE taken_at > date_trunc('month', NOW())) AS screenshots_this_month",
    )
    .fetch_one(&state.pool)
    .await?;
    let signups = sqlx::query_as::<_, Signup>(
        "SELECT created_at::date AS day, COUNT(*) AS companies FROM companies
         WHERE created_at > NOW() - INTERVAL '30 days' GROUP BY 1 ORDER BY 1",
    )
    .fetch_all(&state.pool)
    .await?;
    let config = &state.config;
    let set = |key: &Option<String>| key.as_deref().is_some_and(|k| !k.is_empty());
    let services = Services {
        database: true,
        cloudinary: !config.cloudinary_cloud_name.is_empty(),
        chapa: set(&config.chapa_secret_key),
        santimpay: set(&config.santimpay_secret_key),
    };
    Ok(Json(PlatformStats { totals, signups, services }))
}

#[derive(Serialize, sqlx::FromRow)]
struct SubscriptionRow {
    id: Uuid,
    company_id: Uuid,
    company_name: String,
    provider: String,
    status: String,
    plan: String,
    current_period_end: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
}

async fn subscriptions(
    _admin: SuperAdmin,
    State(state): State<AppState>,
) -> Result<Json<Vec<SubscriptionRow>>, AppError> {
    let rows = sqlx::query_as::<_, SubscriptionRow>(
        "SELECT s.id, s.company_id, c.name AS company_name, s.provider, s.status, s.plan,
                s.current_period_end, s.created_at
         FROM subscriptions s JOIN companies c ON c.id = s.company_id
         ORDER BY s.created_at DESC LIMIT 500",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

// ── Legal pages and operator details ─────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct LegalDocument {
    slug: String,
    title: String,
    body: String,
    version: i32,
    updated_at: DateTime<Utc>,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Operator {
    operator_name: String,
    contact_email: String,
    contact_address: String,
}

async fn load_operator(state: &AppState) -> Result<Operator, AppError> {
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM platform_settings")
        .fetch_all(&state.pool)
        .await?;
    let mut operator = Operator::default();
    for (key, value) in rows {
        match key.as_str() {
            "operator_name" => operator.operator_name = value,
            "contact_email" => operator.contact_email = value,
            "contact_address" => operator.contact_address = value,
            _ => {}
        }
    }
    Ok(operator)
}

async fn load_legal(state: &AppState, slug: &str) -> Result<LegalDocument, AppError> {
    sqlx::query_as::<_, LegalDocument>(
        "SELECT slug, title, body, version, updated_at FROM legal_documents WHERE slug = $1",
    )
    .bind(slug)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Page not found".to_string()))
}

async fn public_legal(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<LegalDocument>, AppError> {
    let mut document = load_legal(&state, &slug).await?;
    let operator = load_operator(&state).await?;
    let or = |value: String, fallback: &str| if value.trim().is_empty() { fallback.to_string() } else { value };
    document.body = document
        .body
        .replace("{{operator}}", &or(operator.operator_name, "Hujii"))
        .replace("{{contact}}", &or(operator.contact_email, "available from your account representative"))
        .replace("{{address}}", &operator.contact_address);
    Ok(Json(document))
}

/// The editable text, placeholders intact.
async fn raw_legal(
    _admin: SuperAdmin,
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<LegalDocument>, AppError> {
    Ok(Json(load_legal(&state, &slug).await?))
}

#[derive(Deserialize)]
struct LegalChange {
    title: String,
    body: String,
}

async fn save_legal(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Json(change): Json<LegalChange>,
) -> Result<(), AppError> {
    if change.title.trim().is_empty() || change.body.trim().is_empty() {
        return Err(AppError::BadRequest("Title and text cannot be empty.".to_string()));
    }
    let done = sqlx::query(
        "UPDATE legal_documents SET title = $1, body = $2, version = version + 1, updated_at = NOW()
         WHERE slug = $3",
    )
    .bind(change.title.trim())
    .bind(&change.body)
    .bind(&slug)
    .execute(&state.pool)
    .await?;
    if done.rows_affected() == 0 {
        return Err(AppError::NotFound("Page not found".to_string()));
    }
    audit(&state, &admin, "legal.update", &slug).await?;
    Ok(())
}

async fn settings(_admin: SuperAdmin, State(state): State<AppState>) -> Result<Json<Operator>, AppError> {
    Ok(Json(load_operator(&state).await?))
}

async fn save_settings(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(operator): Json<Operator>,
) -> Result<(), AppError> {
    for (key, value) in [
        ("operator_name", &operator.operator_name),
        ("contact_email", &operator.contact_email),
        ("contact_address", &operator.contact_address),
    ] {
        sqlx::query(
            "INSERT INTO platform_settings (key, value) VALUES ($1, $2)
             ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        )
        .bind(key)
        .bind(value.trim())
        .execute(&state.pool)
        .await?;
    }
    audit(&state, &admin, "settings.update", "operator details").await?;
    Ok(())
}

// ── Pricing switch ───────────────────────────────────────────────────────────

/// How long an early-access company keeps its plan once pricing is turned on.
const EARLY_ACCESS_NOTICE_DAYS: i32 = 30;

#[derive(Deserialize)]
struct PricingChange {
    paid: bool,
}

/// Turning pricing on gives early-access plans an end date rather than ending
/// them at once, which would delete screenshots. Turning it off removes it.
async fn save_pricing(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(change): Json<PricingChange>,
) -> Result<(), AppError> {
    let mut tx = state.pool.begin().await?;
    sqlx::query(
        "INSERT INTO platform_settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .bind(plans::PAID_SETTING)
    .bind(change.paid.to_string())
    .execute(&mut *tx)
    .await?;
    let ends = if change.paid {
        "UPDATE subscriptions SET current_period_end = NOW() + make_interval(days => $2)
         WHERE provider = $1 AND status = 'active' AND current_period_end IS NULL"
    } else {
        "UPDATE subscriptions SET current_period_end = NULL
         WHERE provider = $1 AND status = 'active' AND current_period_end > NOW() AND $2 > 0"
    };
    sqlx::query(ends)
        .bind(plans::EARLY_ACCESS)
        .bind(EARLY_ACCESS_NOTICE_DAYS)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    audit(&state, &admin, "pricing.update", if change.paid { "paid plans on" } else { "all plans free" }).await?;
    Ok(())
}

// ── Super-admins ─────────────────────────────────────────────────────────────

#[derive(Serialize, sqlx::FromRow)]
struct AdminRow {
    id: Uuid,
    email: String,
    created_at: DateTime<Utc>,
    #[sqlx(default)]
    you: bool,
}

async fn list_admins(admin: SuperAdmin, State(state): State<AppState>) -> Result<Json<Vec<AdminRow>>, AppError> {
    let rows = sqlx::query_as::<_, AdminRow>(
        "SELECT id, email, created_at, id = $1 AS you FROM super_admins ORDER BY created_at",
    )
    .bind(admin.admin_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct NewAdmin {
    email: String,
    password: String,
}

async fn add_admin(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(payload): Json<NewAdmin>,
) -> Result<(), AppError> {
    let email = payload.email.trim().to_lowercase();
    if !email.contains('@') {
        return Err(AppError::BadRequest("Enter a valid email.".to_string()));
    }
    check_password(&payload.password)?;
    let done = sqlx::query(
        "INSERT INTO super_admins (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING",
    )
    .bind(&email)
    .bind(auth::hash_password(&payload.password)?)
    .execute(&state.pool)
    .await?;
    if done.rows_affected() == 0 {
        return Err(AppError::Conflict("That email is already an administrator.".to_string()));
    }
    audit(&state, &admin, "admin.add", &email).await?;
    Ok(())
}

async fn remove_admin(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    // Refusing self-removal also means the last administrator can't be removed.
    if id == admin.admin_id {
        return Err(AppError::BadRequest("You cannot remove your own account.".to_string()));
    }
    let email: String = sqlx::query_scalar("DELETE FROM super_admins WHERE id = $1 RETURNING email")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?
        .ok_or_else(|| AppError::NotFound("Administrator not found".to_string()))?;
    audit(&state, &admin, "admin.remove", &email).await?;
    Ok(())
}

#[derive(Deserialize)]
struct PasswordChange {
    current_password: String,
    new_password: String,
}

async fn change_password(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(payload): Json<PasswordChange>,
) -> Result<(), AppError> {
    check_password(&payload.new_password)?;
    let hash: String = sqlx::query_scalar("SELECT password_hash FROM super_admins WHERE id = $1")
        .bind(admin.admin_id)
        .fetch_one(&state.pool)
        .await?;
    if !auth::verify_password(&payload.current_password, &hash) {
        return Err(AppError::BadRequest("Current password is incorrect.".to_string()));
    }
    sqlx::query("UPDATE super_admins SET password_hash = $1 WHERE id = $2")
        .bind(auth::hash_password(&payload.new_password)?)
        .bind(admin.admin_id)
        .execute(&state.pool)
        .await?;
    audit(&state, &admin, "admin.password", "own password").await?;
    Ok(())
}

#[derive(Serialize, sqlx::FromRow)]
struct AuditRow {
    id: i64,
    actor_email: String,
    action: String,
    target: String,
    created_at: DateTime<Utc>,
}

async fn audit_entries(_admin: SuperAdmin, State(state): State<AppState>) -> Result<Json<Vec<AuditRow>>, AppError> {
    let rows = sqlx::query_as::<_, AuditRow>(
        "SELECT id, actor_email, action, target, created_at FROM audit_log ORDER BY created_at DESC LIMIT 300",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}
