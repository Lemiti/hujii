use axum::{extract::State, routing::post, Json, Router};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{self, CompanyAdmin};
use crate::error::AppError;
use crate::state::AppState;

const DEFAULT_BLOCKLIST: [&str; 3] = ["tiktok", "netflix", "facebook"];

pub fn router() -> Router<AppState> {
    Router::new().route("/signup", post(signup)).route("/login", post(login))
}

fn slugify(name: &str) -> String {
    let slug: String = name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let slug = slug.trim_matches('-').to_string();
    if slug.is_empty() {
        Uuid::new_v4().to_string()
    } else {
        slug
    }
}

#[derive(Deserialize)]
struct SignupRequest {
    company_name: String,
    admin_name: String,
    email: String,
    password: String,
}

#[derive(Serialize)]
struct AuthResponse {
    token: String,
    company_id: Uuid,
}

/// Creates a company (on the free "trial" status) and its first admin.
/// The EULA acknowledgement checkbox is enforced on the dashboard, not
/// re-checked here — this endpoint only records the account.
async fn signup(
    State(state): State<AppState>,
    Json(payload): Json<SignupRequest>,
) -> Result<Json<AuthResponse>, AppError> {
    if payload.password.len() < 8 {
        return Err(AppError::BadRequest("Password must be at least 8 characters.".to_string()));
    }

    let _ = &payload.admin_name; // reserved for a future "admin profile" table
    let email = payload.email.trim().to_lowercase();
    let (company_id, admin_id) = create_company(&state, &payload.company_name, &email, &payload.password).await?;

    let token = auth::issue_company_admin_token(&state.config.jwt_secret, admin_id, company_id)?;
    Ok(Json(AuthResponse { token, company_id }))
}

/// Creates a trial company, its owner account and its starting block rules.
/// Returns (company id, admin id).
pub async fn create_company(
    state: &AppState,
    name: &str,
    email: &str,
    password: &str,
) -> Result<(Uuid, Uuid), AppError> {
    let mut tx = state.pool.begin().await?;
    let taken: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM company_admins WHERE LOWER(email) = $1)")
        .bind(email)
        .fetch_one(&mut *tx)
        .await?;
    if taken {
        return Err(AppError::Conflict("An account with that email already exists.".to_string()));
    }

    // Slugs must be unique; fall back to a short random suffix on collision.
    let mut slug = slugify(name);
    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM companies WHERE slug = $1)")
        .bind(&slug)
        .fetch_one(&mut *tx)
        .await?;
    if exists {
        slug = format!("{slug}-{}", &Uuid::new_v4().to_string()[..8]);
    }

    let company_id: Uuid = sqlx::query_scalar(
        "INSERT INTO companies (name, slug, status) VALUES ($1, $2, 'trial') RETURNING id",
    )
    .bind(name)
    .bind(&slug)
    .fetch_one(&mut *tx)
    .await?;

    let admin_id: Uuid = sqlx::query_scalar(
        "INSERT INTO company_admins (company_id, email, password_hash, role)
         VALUES ($1, $2, $3, 'owner') RETURNING id",
    )
    .bind(company_id)
    .bind(email)
    .bind(auth::hash_password(password)?)
    .fetch_one(&mut *tx)
    .await?;

    // New companies start with these blocked. The owner can pause or delete them.
    sqlx::query("INSERT INTO global_blocklist (company_id, pattern) SELECT $1, UNNEST($2::text[])")
        .bind(company_id)
        .bind(&DEFAULT_BLOCKLIST[..])
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok((company_id, admin_id))
}

#[derive(Deserialize)]
struct LoginRequest {
    email: String,
    password: String,
}

async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, AppError> {
    let row = sqlx::query_as::<_, (Uuid, Uuid, String)>(
        "SELECT id, company_id, password_hash FROM company_admins WHERE LOWER(email) = $1",
    )
    .bind(payload.email.trim().to_lowercase())
    .fetch_optional(&state.pool)
    .await?;

    let Some((admin_id, company_id, password_hash)) = row else {
        return Err(AppError::Unauthorized("Email or password is incorrect.".to_string()));
    };
    if !auth::verify_password(&payload.password, &password_hash) {
        return Err(AppError::Unauthorized("Email or password is incorrect.".to_string()));
    }

    let token = auth::issue_company_admin_token(&state.config.jwt_secret, admin_id, company_id)?;
    Ok(Json(AuthResponse { token, company_id }))
}

// Re-exported so `main.rs` can mount a lightweight "who am I" check if needed later.
#[allow(dead_code)]
pub type AuthenticatedCompanyAdmin = CompanyAdmin;
