use argon2::password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use axum::{
    async_trait,
    extract::{FromRef, FromRequestParts},
    http::request::Parts,
    RequestPartsExt,
};
use axum_extra::headers::{authorization::Bearer, Authorization};
use axum_extra::TypedHeader;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::AppError;
use crate::state::AppState;

const TOKEN_TTL_SECONDS: usize = 60 * 60 * 24 * 7; // 7 days

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    SuperAdmin,
    CompanyAdmin,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,
    pub role: Role,
    pub company_id: Option<String>,
    pub exp: usize,
}

pub fn hash_password(plain: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(plain.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_password(plain: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok()
}

fn now_plus_ttl() -> usize {
    let now = chrono::Utc::now().timestamp() as usize;
    now + TOKEN_TTL_SECONDS
}

pub fn issue_super_admin_token(secret: &str, admin_id: Uuid) -> Result<String, AppError> {
    let claims = Claims {
        sub: admin_id.to_string(),
        role: Role::SuperAdmin,
        company_id: None,
        exp: now_plus_ttl(),
    };
    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|e| AppError::Internal(format!("Token signing failed: {e}")))
}

pub fn issue_company_admin_token(
    secret: &str,
    admin_id: Uuid,
    company_id: Uuid,
) -> Result<String, AppError> {
    let claims = Claims {
        sub: admin_id.to_string(),
        role: Role::CompanyAdmin,
        company_id: Some(company_id.to_string()),
        exp: now_plus_ttl(),
    };
    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|e| AppError::Internal(format!("Token signing failed: {e}")))
}

fn decode_claims(secret: &str, token: &str) -> Result<Claims, AppError> {
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|_| AppError::Unauthorized("Invalid or expired session".to_string()))
}

/// Extractor for an authenticated super-admin. Rejects anything else.
pub struct SuperAdmin {
    pub admin_id: Uuid,
}

#[async_trait]
impl<S> FromRequestParts<S> for SuperAdmin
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
            .map_err(|_| AppError::Unauthorized("Missing bearer token".to_string()))?;
        let claims = decode_claims(&app_state.config.jwt_secret, bearer.token())?;
        if claims.role != Role::SuperAdmin {
            return Err(AppError::Forbidden("Super-admin access required".to_string()));
        }
        let admin_id = Uuid::parse_str(&claims.sub)
            .map_err(|_| AppError::Unauthorized("Invalid session".to_string()))?;
        let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM super_admins WHERE id = $1)")
            .bind(admin_id)
            .fetch_one(&app_state.pool)
            .await?;
        if !exists {
            return Err(AppError::Unauthorized("Invalid session".to_string()));
        }
        Ok(SuperAdmin { admin_id })
    }
}

/// Extractor for an authenticated company admin, scoped to their company.
pub struct CompanyAdmin {
    pub admin_id: Uuid,
    pub company_id: Uuid,
}

#[async_trait]
impl<S> FromRequestParts<S> for CompanyAdmin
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
            .map_err(|_| AppError::Unauthorized("Missing bearer token".to_string()))?;
        let claims = decode_claims(&app_state.config.jwt_secret, bearer.token())?;
        if claims.role != Role::CompanyAdmin {
            return Err(AppError::Forbidden("Company admin access required".to_string()));
        }
        let admin_id = Uuid::parse_str(&claims.sub)
            .map_err(|_| AppError::Unauthorized("Invalid session".to_string()))?;
        let company_id = claims
            .company_id
            .as_deref()
            .and_then(|s| Uuid::parse_str(s).ok())
            .ok_or_else(|| AppError::Unauthorized("Invalid session".to_string()))?;
        let status: Option<String> = sqlx::query_scalar("SELECT status FROM companies WHERE id = $1")
            .bind(company_id)
            .fetch_optional(&app_state.pool)
            .await?;
        match status.as_deref() {
            None => return Err(AppError::Unauthorized("Invalid session".to_string())),
            Some("suspended") => {
                return Err(AppError::Forbidden("This company account is suspended.".to_string()))
            }
            _ => {}
        }
        Ok(CompanyAdmin { admin_id, company_id })
    }
}
