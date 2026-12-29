use rusqlite::{params, Connection, Result};
use serde::Serialize;
use std::path::PathBuf;

/// Represents a single cached telemetry log entry.
#[derive(Debug, Serialize, Clone)]
pub struct Log {
    pub id: i64,
    pub window_title: String,
    pub executable_name: String,
    pub recorded_at: String,
}

/// Resolves the path to the local SQLite cache database.
///   - Windows: %APPDATA%\Local\hujii
///   - Linux/macOS: $HOME/.local/share/hujii (or $XDG_DATA_HOME/hujii)
fn db_path() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("hujii").join("hujii_cache.db")
}

/// Opens (or creates) the SQLite database and ensures all tables exist.
pub fn init_db() -> Result<Connection> {
    let path = db_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).expect("Failed to create app data directory for hujii cache");
    }

    let conn = Connection::open(&path)?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS offline_telemetry (
            id              INTEGER PRIMARY KEY,
            window_title    TEXT NOT NULL,
            executable_name TEXT NOT NULL,
            recorded_at     TEXT NOT NULL
        );
        -- Simple key/value store: device_token, cached_blocklist (JSON), etc.
        -- Lets the agent remember its enrollment and last-known blocklist
        -- across restarts and offline periods.
        CREATE TABLE IF NOT EXISTS kv (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );",
    )?;
    Ok(conn)
}

// ── Telemetry cache ──────────────────────────────────────────────────────────

pub fn insert_log(title: &str, exec: &str, time: &str) -> Result<()> {
    let conn = init_db()?;
    conn.execute(
        "INSERT INTO offline_telemetry (window_title, executable_name, recorded_at) VALUES (?1, ?2, ?3)",
        params![title, exec, time],
    )?;
    Ok(())
}

pub fn get_all_logs() -> Result<Vec<Log>> {
    let conn = init_db()?;
    let mut stmt = conn.prepare(
        "SELECT id, window_title, executable_name, recorded_at FROM offline_telemetry ORDER BY id ASC",
    )?;
    let logs = stmt
        .query_map([], |row| {
            Ok(Log {
                id: row.get(0)?,
                window_title: row.get(1)?,
                executable_name: row.get(2)?,
                recorded_at: row.get(3)?,
            })
        })?
        .filter_map(|r| r.ok())
        .collect();
    Ok(logs)
}

/// Deletes only the given rows (by id), so a partially-successful chunked
/// upload doesn't wipe records that never made it to the server — the bug
/// recorded as H2 in docs/04-issues-report.md.
pub fn delete_logs(ids: &[i64]) -> Result<()> {
    if ids.is_empty() {
        return Ok(());
    }
    let conn = init_db()?;
    let placeholders: Vec<String> = ids.iter().map(|id| id.to_string()).collect();
    conn.execute(
        &format!("DELETE FROM offline_telemetry WHERE id IN ({})", placeholders.join(",")),
        [],
    )?;
    Ok(())
}

// ── Key/value store ──────────────────────────────────────────────────────────

pub fn get_kv(key: &str) -> Option<String> {
    let conn = init_db().ok()?;
    conn.query_row("SELECT value FROM kv WHERE key = ?1", params![key], |row| row.get(0)).ok()
}

pub fn set_kv(key: &str, value: &str) -> Result<()> {
    let conn = init_db()?;
    conn.execute(
        "INSERT INTO kv (key, value) VALUES (?1, ?2)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

/// Drops everything still waiting to be sent.
pub fn clear_logs() -> Result<()> {
    init_db()?.execute("DELETE FROM offline_telemetry", [])?;
    Ok(())
}

pub fn delete_kv(key: &str) -> Result<()> {
    let conn = init_db()?;
    conn.execute("DELETE FROM kv WHERE key = ?1", params![key])?;
    Ok(())
}
