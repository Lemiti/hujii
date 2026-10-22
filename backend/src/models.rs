use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// ── Heartbeat ────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct HeartbeatRequest {
    pub device_id: String,
    pub name: String,
}

#[derive(Debug, Serialize)]
pub struct HeartbeatResponse {
    pub status: String,
    pub server_time: DateTime<Utc>,
}

// ── Telemetry ─────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct TelemetryLogItem {
    pub window_title: String,
    pub executable_name: String,
    pub recorded_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct TelemetryRequest {
    pub device_id: String,
    pub logs: Vec<TelemetryLogItem>,
}

#[derive(Debug, Serialize)]
pub struct TelemetryResponse {
    pub ingested: usize,
}

/// A single telemetry row returned to the dashboard
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct TelemetryLogRow {
    pub id: i64,
    pub device_id: Option<String>,
    pub window_title: String,
    pub executable_name: String,
    pub recorded_at: DateTime<Utc>,
}

// ── Blocklist ─────────────────────────────────────────────────────────────────

/// Rich blocklist entry returned to the dashboard
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct BlocklistEntry {
    pub id: Uuid,
    pub pattern: String,
    pub is_active: bool,
    pub created_at: Option<DateTime<Utc>>,
}

/// Request body for adding a new blocklist pattern
#[derive(Debug, Deserialize)]
pub struct AddBlocklistRequest {
    pub pattern: String,
}
