mod chapa;
mod santimpay;

use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::CompanyAdmin;
use crate::error::AppError;
use crate::state::AppState;

pub fn company_router() -> Router<AppState> {
    Router::new()
        .route("/subscription", get(get_subscription))
        .route("/checkout", post(init_checkout))
}

pub fn webhook_router() -> Router<AppState> {
    Router::new()
        .route("/chapa", post(chapa::webhook))
        .route("/santimpay", post(santimpay::webhook))
}

/// A subscription payment provider. `chapa` and `santimpay` implement this
/// today; a `stripe` module can be added later behind the same shape without
/// touching the endpoints above.
#[allow(async_fn_in_trait)]
pub trait PaymentProvider {
    async fn init_checkout(
        &self,
        company_id: Uuid,
        company_name: &str,
        plan: &str,
    ) -> Result<String, AppError>; // returns a checkout URL

    // Not called yet; kept for logging once more than one provider is live.
    #[allow(dead_code)]
    fn name(&self) -> &'static str;
}

#[derive(Serialize, sqlx::FromRow)]
struct SubscriptionRow {
    provider: String,
    status: String,
    plan: String,
    current_period_end: Option<DateTime<Utc>>,
}

async fn get_subscription(
    admin: CompanyAdmin,
    State(state): State<AppState>,
) -> Result<Json<Option<SubscriptionRow>>, AppError> {
    let row = sqlx::query_as::<_, SubscriptionRow>(
        "SELECT provider, status, plan, current_period_end FROM subscriptions
         WHERE company_id = $1 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(admin.company_id)
    .fetch_optional(&state.pool)
    .await?;
    Ok(Json(row))
}

#[derive(Deserialize)]
struct CheckoutRequest {
    provider: String, // "chapa" | "santimpay"
    plan: String,
}

#[derive(Serialize)]
struct CheckoutResponse {
    checkout_url: String,
}

async fn init_checkout(
    admin: CompanyAdmin,
    State(state): State<AppState>,
    Json(payload): Json<CheckoutRequest>,
) -> Result<Json<CheckoutResponse>, AppError> {
    let company_name: String = sqlx::query_scalar("SELECT name FROM companies WHERE id = $1")
        .bind(admin.company_id)
        .fetch_one(&state.pool)
        .await?;

    let checkout_url = match payload.provider.as_str() {
        "chapa" => {
            let provider = chapa::Chapa::new(&state.config)?;
            provider.init_checkout(admin.company_id, &company_name, &payload.plan).await?
        }
        "santimpay" => {
            let provider = santimpay::SantimPay::new(&state.config)?;
            provider.init_checkout(admin.company_id, &company_name, &payload.plan).await?
        }
        other => return Err(AppError::BadRequest(format!("Unknown payment provider: {other}"))),
    };

    sqlx::query(
        "INSERT INTO subscriptions (company_id, provider, status, plan)
         VALUES ($1, $2, 'pending', $3)",
    )
    .bind(admin.company_id)
    .bind(&payload.provider)
    .bind(&payload.plan)
    .execute(&state.pool)
    .await?;

    Ok(Json(CheckoutResponse { checkout_url }))
}

/// Shared by both providers' webhook handlers to flip a company's
/// subscription to active once payment is confirmed.
pub(crate) async fn mark_active(
    state: &AppState,
    company_ref: &str,
    provider: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE subscriptions SET status = 'active', provider_ref = $1, current_period_end = NOW() + INTERVAL '30 days'
         WHERE company_id = (SELECT id FROM companies WHERE id::text = $1 OR slug = $1 LIMIT 1)
           AND provider = $2 AND status = 'pending'",
    )
    .bind(company_ref)
    .bind(provider)
    .execute(&state.pool)
    .await?;
    sqlx::query(
        "UPDATE companies SET status = 'active' WHERE id::text = $1 OR slug = $1",
    )
    .bind(company_ref)
    .execute(&state.pool)
    .await?;
    Ok(())
}
