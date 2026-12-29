//! SantimPay (Ethiopian payment gateway) subscription checkout.
//! API docs: <https://developer.santimpay.com/>.

use axum::{extract::State, Json};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use super::{mark_active, PaymentProvider};
use crate::config::Config;
use crate::error::AppError;
use crate::state::AppState;

pub struct SantimPay {
    secret_key: String,
}

impl SantimPay {
    pub fn new(config: &Config) -> Result<Self, AppError> {
        let secret_key = config.santimpay_secret_key.clone().ok_or_else(|| {
            AppError::Internal("SantimPay is not configured (SANTIMPAY_SECRET_KEY)".to_string())
        })?;
        Ok(SantimPay { secret_key })
    }
}

impl PaymentProvider for SantimPay {
    async fn init_checkout(
        &self,
        company_id: Uuid,
        company_name: &str,
        plan: &str,
    ) -> Result<String, AppError> {
        let tx_id = format!("hujii-{company_id}-{}", Uuid::new_v4());
        let client = reqwest::Client::new();
        let resp = client
            .post("https://api.santimpay.com/api/v1/gateway/initiate-payment")
            .bearer_auth(&self.secret_key)
            .json(&json!({
                "id": tx_id,
                "amount": plan_amount_etb(plan),
                "reason": format!("Hujii subscription for {company_name}"),
                "notifyUrl": "https://hujii.example/api/v1/webhooks/santimpay",
                "thirdPartyId": company_id.to_string(),
            }))
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("SantimPay request failed: {e}")))?;

        let body: SantimPayInitResponse = resp
            .json()
            .await
            .map_err(|e| AppError::Internal(format!("SantimPay response was not understood: {e}")))?;

        body.checkout_url
            .ok_or_else(|| AppError::Internal("SantimPay did not return a checkout URL".to_string()))
    }

    fn name(&self) -> &'static str {
        "santimpay"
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
struct SantimPayInitResponse {
    #[serde(rename = "checkoutUrl")]
    checkout_url: Option<String>,
}

#[derive(Deserialize)]
pub struct SantimPayWebhookPayload {
    pub status: String,
    #[serde(rename = "thirdPartyId")]
    pub third_party_id: String,
}

/// SantimPay posts a webhook on each transaction status change. Signature
/// verification should be added before this goes to production, once the
/// live secret is available to test against.
pub async fn webhook(
    State(state): State<AppState>,
    Json(payload): Json<SantimPayWebhookPayload>,
) -> Result<(), AppError> {
    if payload.status.eq_ignore_ascii_case("completed") {
        mark_active(&state, &payload.third_party_id, "santimpay").await?;
    }
    Ok(())
}
