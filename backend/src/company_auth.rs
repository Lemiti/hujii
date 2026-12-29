use axum::{extract::State, routing::post, Json, Router};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::{self, CompanyAdmin};
use crate::error::AppError;
use crate::state::AppState;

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

    let email = payload.email.trim().to_lowercase();
    let mut tx = state.pool.begin().await?;
    let taken: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM company_admins WHERE LOWER(email) = $1)")
        .bind(&email)
        .fetch_one(&mut *tx)
        .await?;
    if taken {
        return Err(AppError::Conflict("An account with that email already exists.".to_string()));
    }
    let mut slug = slugify(&payload.company_name);

    // Slugs must be unique; fall back to a short random suffix on collision.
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
    .bind(&payload.company_name)
    .bind(&slug)
    .fetch_one(&mut *tx)
    .await?;

    let password_hash = auth::hash_password(&payload.password)?;
    let admin_id: Uuid = sqlx::query_scalar(
        "INSERT INTO company_admins (company_id, email, password_hash, role)
         VALUES ($1, $2, $3, 'owner') RETURNING id",
    )
    .bind(company_id)
    .bind(&email)
    .bind(&password_hash)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(ref db_err) if db_err.is_unique_violation() => {
            AppError::Conflict("An account with that email already exists.".to_string())
        }
        other => other.into(),
    })?;
    let _ = &payload.admin_name; // reserved for a future "admin profile" table

    tx.commit().await?;

    let token = auth::issue_company_admin_token(&state.config.jwt_secret, admin_id, company_id)?;
    Ok(Json(AuthResponse { token, company_id }))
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
