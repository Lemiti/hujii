//! SantimPay (Ethiopian payment gateway) subscription checkout.
//! API docs: <https://developer.santimpay.com/>.

use axum::extract::State;
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use super::PaymentProvider;
use crate::config::Config;
use crate::error::AppError;
use crate::plans::Plan;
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
        plan: &Plan,
        tx_ref: &str,
    ) -> Result<String, AppError> {
        let client = reqwest::Client::new();
        let resp = client
            .post("https://api.santimpay.com/api/v1/gateway/initiate-payment")
            .bearer_auth(&self.secret_key)
            .json(&json!({
                "id": tx_ref,
                "amount": plan.price_etb,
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

#[derive(Deserialize)]
struct SantimPayInitResponse {
    #[serde(rename = "checkoutUrl")]
    checkout_url: Option<String>,
}

/// SantimPay's notices are not verified yet, so they never grant a plan: a
/// platform administrator confirms the payment and sets the plan by hand.
pub async fn webhook(State(_state): State<AppState>, body: String) -> Result<(), AppError> {
    tracing::info!("SantimPay notice received, awaiting manual confirmation ({} bytes)", body.len());
    Ok(())
}