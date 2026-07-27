use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use sqlx::{PgPool, QueryBuilder};
use tracing::error;

use crate::models::{
    HeartbeatRequest, HeartbeatResponse, TelemetryRequest, TelemetryResponse,
};

/// POST /api/v1/heartbeat
/// Upserts employee record in employees and updates last_seen = NOW()
pub async fn heartbeat_handler(
    State(pool): State<PgPool>,
    Json(payload): Json<HeartbeatRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let now = Utc::now();

    sqlx::query(
        r#"
        INSERT INTO employees (device_id, name, last_seen)
        VALUES ($1, $2, $3)
        ON CONFLICT (device_id)
        DO UPDATE SET name = EXCLUDED.name, last_seen = EXCLUDED.last_seen
        "#,
    )
    .bind(&payload.device_id)
    .bind(&payload.name)
    .bind(now)
    .execute(&pool)
    .await
    .map_err(|e| {
        error!("Failed to upsert employee: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    let response = HeartbeatResponse {
        status: "acknowledged".to_string(),
        server_time: now,
    };

    Ok((StatusCode::OK, Json(response)))
}

/// POST /api/v1/telemetry
/// Batch inserts array into telemetry_logs table
pub async fn telemetry_handler(
    State(pool): State<PgPool>,
    Json(payload): Json<TelemetryRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    if payload.logs.is_empty() {
        return Ok((
            StatusCode::CREATED,
            Json(TelemetryResponse { ingested: 0 }),
        ));
    }

    let count = payload.logs.len();

    let mut query_builder: QueryBuilder<'_, sqlx::Postgres> = QueryBuilder::new(
        "INSERT INTO telemetry_logs (device_id, window_title, executable_name, recorded_at) ",
    );

    query_builder.push_values(&payload.logs, |mut b, log| {
        b.push_bind(&payload.device_id)
            .push_bind(&log.window_title)
            .push_bind(&log.executable_name)
            .push_bind(log.recorded_at);
    });

    let query = query_builder.build();

    query.execute(&pool).await.map_err(|e| {
        error!("Failed to batch insert telemetry logs: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    Ok((
        StatusCode::CREATED,
        Json(TelemetryResponse { ingested: count }),
    ))
}

/// GET /api/v1/blocklist
/// Fetches all active patterns from global_blocklist
pub async fn blocklist_handler(
    State(pool): State<PgPool>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let patterns = sqlx::query_scalar::<_, String>(
        "SELECT pattern FROM global_blocklist WHERE is_active = true",
    )
    .fetch_all(&pool)
    .await
    .map_err(|e| {
        error!("Failed to fetch blocklist: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    Ok((StatusCode::OK, Json(patterns)))
}
