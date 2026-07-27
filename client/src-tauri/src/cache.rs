use rusqlite::{params, Connection, Result};
use serde::Serialize;
use std::path::PathBuf;

/// Represents a single cached telemetry log entry.
#[derive(Debug, Serialize)]
pub struct Log {
    pub id: i64,
    pub window_title: String,
    pub executable_name: String,
    pub recorded_at: String,
}

/// Resolves the path to the local SQLite cache database.
/// On all platforms, uses the app-local data directory:
///   - Windows: %APPDATA%\Local\hujii
///   - Linux/macOS: $HOME/.local/share/hujii (or $XDG_DATA_HOME/hujii)
fn db_path() -> PathBuf {
    let base = dirs::data_local_dir()
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("hujii").join("hujii_cache.db")
}

/// Opens (or creates) the SQLite database and ensures the
/// `offline_telemetry` table exists. Returns the connection.
pub fn init_db() -> Result<Connection> {
    let path = db_path();

    // Ensure the parent directory exists
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .expect("Failed to create app data directory for hujii cache");
    }

    let conn = Connection::open(&path)?;

    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS offline_telemetry (
            id              INTEGER PRIMARY KEY,
            window_title    TEXT NOT NULL,
            executable_name TEXT NOT NULL,
            recorded_at     TEXT NOT NULL
        );",
    )?;

    Ok(conn)
}

/// Inserts a single telemetry log entry into the local cache.
pub fn insert_log(title: &str, exec: &str, time: &str) -> Result<()> {
    let conn = init_db()?;

    conn.execute(
        "INSERT INTO offline_telemetry (window_title, executable_name, recorded_at)
         VALUES (?1, ?2, ?3)",
        params![title, exec, time],
    )?;

    Ok(())
}

/// Retrieves all cached log entries from the local database.
pub fn get_all_logs() -> Result<Vec<Log>> {
    let conn = init_db()?;

    let mut stmt = conn.prepare(
        "SELECT id, window_title, executable_name, recorded_at
         FROM offline_telemetry
         ORDER BY id ASC",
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

/// Deletes all rows from the offline_telemetry table.
/// Call this after a successful upload to the backend.
pub fn clear_logs() -> Result<()> {
    let conn = init_db()?;
    conn.execute("DELETE FROM offline_telemetry", [])?;
    Ok(())
}
