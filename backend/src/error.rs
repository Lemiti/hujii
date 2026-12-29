use axum::{http::StatusCode, response::IntoResponse, Json};
use serde_json::json;

/// A single error type used by every handler, so failures always come back
/// as `{"message": "..."}` with a sensible status code instead of the mix of
/// plain-text and ad-hoc JSON the v1 handlers used.
pub enum AppError {
    BadRequest(String),
    Unauthorized(String),
    Forbidden(String),
    /// The company's plan does not include this.
    PlanRequired(String),
    NotFound(String),
    Conflict(String),
    PayloadTooLarge(String),
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> axum::response::Response {
        let (status, message) = match self {
            AppError::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            AppError::Unauthorized(m) => (StatusCode::UNAUTHORIZED, m),
            AppError::Forbidden(m) => (StatusCode::FORBIDDEN, m),
            AppError::PlanRequired(m) => (StatusCode::PAYMENT_REQUIRED, m),
            AppError::NotFound(m) => (StatusCode::NOT_FOUND, m),
            AppError::Conflict(m) => (StatusCode::CONFLICT, m),
            AppError::PayloadTooLarge(m) => (StatusCode::PAYLOAD_TOO_LARGE, m),
            AppError::Internal(m) => (StatusCode::INTERNAL_SERVER_ERROR, m),
        };
        (status, Json(json!({ "message": message }))).into_response()
    }
}

impl From<sqlx::Error> for AppError {
    fn from(e: sqlx::Error) -> Self {
        tracing::error!("database error: {:?}", e);
        AppError::Internal("Database error".to_string())
    }
}
