//! Chapa (Ethiopian payment gateway) subscription checkout.
//! API docs: <https://developer.chapa.co/>.

use axum::{extract::State, Json};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use super::{mark_active, PaymentProvider};
use crate::config::Config;
use crate::error::AppError;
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
        plan: &str,
    ) -> Result<String, AppError> {
        let tx_ref = format!("hujii-{company_id}-{}", Uuid::new_v4());
        let client = reqwest::Client::new();
        let resp = client
            .post("https://api.chapa.co/v1/transaction/initialize")
            .bearer_auth(&self.secret_key)
            .json(&json!({
                "amount": plan_amount_etb(plan),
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

fn plan_amount_etb(plan: &str) -> u32 {
    match plan {
        "starter" => 1500,
        "business" => 4500,
        "enterprise" => 12000,
        _ => 1500,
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
    pub status: String,
    pub meta: Option<ChapaWebhookMeta>,
}

#[derive(Deserialize)]
pub struct ChapaWebhookMeta {
    pub company_id: String,
}

/// Chapa posts a webhook on each transaction status change. Signature
/// verification (`x-chapa-signature`) should be added before this goes to
/// production; left as a TODO since it needs the live secret to test against.
pub async fn webhook(
    State(state): State<AppState>,
    Json(payload): Json<ChapaWebhookPayload>,
) -> Result<(), AppError> {
    if payload.status == "success" {
        if let Some(meta) = payload.meta {
            mark_active(&state, &meta.company_id, "chapa").await?;
        }
    }
    Ok(())
}
