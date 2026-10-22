use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use sqlx::{PgPool, QueryBuilder};
use tracing::error;
use uuid::Uuid;

use crate::models::{
    AddBlocklistRequest, BlocklistEntry, HeartbeatRequest, HeartbeatResponse, TelemetryLogRow,
    TelemetryRequest, TelemetryResponse,
};

// ── Heartbeat ────────────────────────────────────────────────────────────────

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

// ── Telemetry ─────────────────────────────────────────────────────────────────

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

/// GET /api/v1/telemetry
/// Returns the last 200 telemetry log rows, newest first (for dashboard)
pub async fn get_telemetry_handler(
    State(pool): State<PgPool>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let rows = sqlx::query_as::<_, TelemetryLogRow>(
        r#"
        SELECT id, device_id, window_title, executable_name, recorded_at
        FROM telemetry_logs
        ORDER BY recorded_at DESC
        LIMIT 200
        "#,
    )
    .fetch_all(&pool)
    .await
    .map_err(|e| {
        error!("Failed to fetch telemetry logs: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    Ok((StatusCode::OK, Json(rows)))
}

// ── Blocklist ─────────────────────────────────────────────────────────────────

/// GET /api/v1/blocklist (Tauri client — returns Vec<String> for compatibility)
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

/// GET /api/v1/blocklist/entries (Dashboard — returns full BlocklistEntry rows)
pub async fn get_blocklist_handler(
    State(pool): State<PgPool>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let entries = sqlx::query_as::<_, BlocklistEntry>(
        "SELECT id, pattern, is_active, created_at FROM global_blocklist ORDER BY created_at DESC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|e| {
        error!("Failed to fetch blocklist entries: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    Ok((StatusCode::OK, Json(entries)))
}

/// POST /api/v1/blocklist/entries
/// Inserts a new pattern into global_blocklist
pub async fn add_blocklist_handler(
    State(pool): State<PgPool>,
    Json(payload): Json<AddBlocklistRequest>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let pattern = payload.pattern.trim().to_lowercase();
    if pattern.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Pattern cannot be empty".to_string()));
    }

    let entry = sqlx::query_as::<_, BlocklistEntry>(
        r#"
        INSERT INTO global_blocklist (id, pattern)
        VALUES (gen_random_uuid(), $1)
        ON CONFLICT (pattern) DO UPDATE SET is_active = true
        RETURNING id, pattern, is_active, created_at
        "#,
    )
    .bind(&pattern)
    .fetch_one(&pool)
    .await
    .map_err(|e| {
        error!("Failed to insert blocklist entry: {:?}", e);
        (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
    })?;

    Ok((StatusCode::CREATED, Json(entry)))
}

/// DELETE /api/v1/blocklist/entries/:id
/// Hard-deletes a blocklist entry by UUID
pub async fn delete_blocklist_handler(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<impl IntoResponse, (StatusCode, String)> {
    let result = sqlx::query("DELETE FROM global_blocklist WHERE id = $1")
        .bind(id)
        .execute(&pool)
        .await
        .map_err(|e| {
            error!("Failed to delete blocklist entry: {:?}", e);
            (StatusCode::INTERNAL_SERVER_ERROR, "Database error".to_string())
        })?;

    if result.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "Entry not found".to_string()));
    }

    Ok(StatusCode::NO_CONTENT)
}
