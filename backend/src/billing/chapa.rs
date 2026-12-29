//! Chapa (Ethiopian payment gateway) subscription checkout.
//! API docs: <https://developer.chapa.co/>.

use axum::{extract::State, Json};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use super::{mark_active, pending_plan, PaymentProvider};
use crate::config::Config;
use crate::error::AppError;
use crate::plans::Plan;
use crate::state::AppState;

pub struct Chapa {
    secret_key: String,
}

impl Chapa {
    pub fn new(config: &Config) -> Result<Self, AppError> {
        let secret_key = config
            .chapa_secret_key
            .clone()
            .ok_or_else(|| AppError::Internal("Chapa is not configured (CHAPA_SECRET_KEY)".to_string()))?;
        Ok(Chapa { secret_key })
    }
}

impl PaymentProvider for Chapa {
    async fn init_checkout(
        &self,
        company_id: Uuid,
        company_name: &str,
        plan: &Plan,
        tx_ref: &str,
    ) -> Result<String, AppError> {
        let client = reqwest::Client::new();
        let resp = client
            .post("https://api.chapa.co/v1/transaction/initialize")
            .bearer_auth(&self.secret_key)
            .json(&json!({
                "amount": plan.price_etb,
                "currency": "ETB",
                "tx_ref": tx_ref,
                "customization": { "title": "Hujii plan", "description": company_name },
                // Chapa looks up the company by this reference in the webhook.
                "meta": { "company_id": company_id.to_string() },
            }))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("Chapa request failed: {e}")))?;

        let body: ChapaInitResponse = resp
            .json()
            .await
            .map_err(|e| AppError::Internal(format!("Chapa response was not understood: {e}")))?;

        body.data
            .map(|d| d.checkout_url)
            .ok_or_else(|| AppError::Internal(format!("Chapa did not return a checkout URL: {}", body.message)))
    }

    fn name(&self) -> &'static str {
        "chapa"
    }
}

#[derive(Deserialize)]
struct ChapaInitResponse {
    message: String,
    data: Option<ChapaInitData>,
}

#[derive(Deserialize)]
struct ChapaInitData {
    checkout_url: String,
}

#[derive(Deserialize)]
pub struct ChapaWebhookPayload {
    pub tx_ref: String,
}

/// The webhook only names a transaction. Whether it was really paid, and how
/// much, is asked of Chapa directly, so a forged webhook changes nothing.
pub async fn webhook(
    State(state): State<AppState>,
    Json(payload): Json<ChapaWebhookPayload>,
) -> Result<(), AppError> {
    let Some(plan) = pending_plan(&state, "chapa", &payload.tx_ref).await? else {
        return Ok(());
    };
    let secret = Chapa::new(&state.config)?.secret_key;
    let body: serde_json::Value = reqwest::Client::new()
        .get(format!("https://api.chapa.co/v1/transaction/verify/{}", payload.tx_ref))
        .bearer_auth(secret)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Chapa request failed: {e}")))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Chapa response was not understood: {e}")))?;

    let data = &body["data"];
    let amount = data["amount"]
        .as_f64()
        .or_else(|| data["amount"].as_str().and_then(|a| a.parse().ok()))
        .unwrap_or(0.0);
    if data["status"] == "success" && data["currency"] == "ETB" && amount >= f64::from(plan.price_etb) {
        mark_active(&state, "chapa", &payload.tx_ref).await?;
    }
    Ok(())
}