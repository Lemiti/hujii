use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

// Heartbeat models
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

// Telemetry models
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
