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
use crate::plans::{self, Plan};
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
        plan: &Plan,
        tx_ref: &str,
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
    #[serde(default)]
    provider: String, // "chapa" | "santimpay"; not needed while pricing is off
    plan: String,
}

#[derive(Serialize)]
struct CheckoutResponse {
    /// `None` when the plan started at once, with nothing to pay.
    checkout_url: Option<String>,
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

    let plan = plans::by_id(&payload.plan)
        .filter(|plan| plan.price_etb > 0)
        .ok_or_else(|| AppError::BadRequest("Unknown plan.".to_string()))?;
    if !plans::paid_enabled(&state.pool).await? {
        start_free(&state, admin.company_id, plan).await?;
        return Ok(Json(CheckoutResponse { checkout_url: None }));
    }
    let tx_ref = format!("hujii-{}-{}", admin.company_id.simple(), &Uuid::new_v4().simple().to_string()[..12]);

    let checkout_url = match payload.provider.as_str() {
        "chapa" => {
            let provider = chapa::Chapa::new(&state.config)?;
            provider.init_checkout(admin.company_id, &company_name, plan, &tx_ref).await?
        }
        "santimpay" => {
            let provider = santimpay::SantimPay::new(&state.config)?;
            provider.init_checkout(admin.company_id, &company_name, plan, &tx_ref).await?
        }
        other => return Err(AppError::BadRequest(format!("Unknown payment provider: {other}"))),
    };

    sqlx::query(
        "INSERT INTO subscriptions (company_id, provider, status, plan, provider_ref)
         VALUES ($1, $2, 'pending', $3, $4)",
    )
    .bind(admin.company_id)
    .bind(&payload.provider)
    .bind(plan.id)
    .bind(&tx_ref)
    .execute(&state.pool)
    .await?;

    Ok(Json(CheckoutResponse { checkout_url: Some(checkout_url) }))
}

/// Puts the company on a plan without payment, replacing whatever it had. No end
/// date: one is set if an administrator turns pricing on.
async fn start_free(state: &AppState, company_id: Uuid, plan: &Plan) -> Result<(), AppError> {
    let mut tx = state.pool.begin().await?;
    sqlx::query("UPDATE subscriptions SET status = 'canceled' WHERE company_id = $1 AND status = 'active'")
        .bind(company_id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO subscriptions (company_id, provider, status, plan) VALUES ($1, $2, 'active', $3)")
        .bind(company_id)
        .bind(plans::EARLY_ACCESS)
        .bind(plan.id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE companies SET status = 'active' WHERE id = $1 AND status <> 'suspended'")
        .bind(company_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

/// The plan waiting to be paid for by this transaction, if there is one.
pub(crate) async fn pending_plan(
    state: &AppState,
    provider: &str,
    tx_ref: &str,
) -> Result<Option<&'static Plan>, AppError> {
    let plan: Option<String> = sqlx::query_scalar(
        "SELECT plan FROM subscriptions WHERE provider = $1 AND provider_ref = $2 AND status = 'pending'",
    )
    .bind(provider)
    .bind(tx_ref)
    .fetch_optional(&state.pool)
    .await?;
    Ok(plan.as_deref().and_then(plans::by_id))
}

/// Activates a payment the provider has confirmed. A suspension stays in place.
pub(crate) async fn mark_active(state: &AppState, provider: &str, tx_ref: &str) -> Result<(), AppError> {
    let company_id: Option<Uuid> = sqlx::query_scalar(
        "UPDATE subscriptions SET status = 'active', current_period_end = NOW() + INTERVAL '30 days'
         WHERE provider = $1 AND provider_ref = $2 AND status = 'pending'
         RETURNING company_id",
    )
    .bind(provider)
    .bind(tx_ref)
    .fetch_optional(&state.pool)
    .await?;
    if let Some(id) = company_id {
        sqlx::query("UPDATE companies SET status = 'active' WHERE id = $1 AND status <> 'suspended'")
            .bind(id)
            .execute(&state.pool)
            .await?;
    }
    Ok(())
}