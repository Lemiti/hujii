//! Agent updates. The platform admin publishes a release; agents ask for the
//! latest one and prompt the person at the computer to install it.
//!
//! The installer is signed when it is built, and the agent refuses anything
//! whose signature does not match, so this server only passes the details on.

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{delete, get},
    Json, Router,
};
use chrono::{DateTime, Utc};
use semver::Version;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::auth::SuperAdmin;
use crate::error::AppError;
use crate::platform;
use crate::state::AppState;

/// How a `.sig` file from the Tauri build begins ("untrusted comment:" in base64).
const SIGNATURE_PREFIX: &str = "dW50cnVzdGVkIGNvbW1lbnQ6";

pub fn admin_router() -> Router<AppState> {
    Router::new()
        .route("/releases", get(list).post(publish))
        .route("/releases/:id", delete(withdraw))
}

/// Public: what it returns is useless without a matching signing key.
pub fn agent_router() -> Router<AppState> {
    Router::new().route("/update", get(latest))
}

#[derive(Serialize, sqlx::FromRow)]
struct Release {
    id: Uuid,
    version: String,
    url: String,
    signature: String,
    notes: String,
    published_at: DateTime<Utc>,
}

/// Newest version first.
async fn all_releases(state: &AppState) -> Result<Vec<Release>, AppError> {
    let mut releases = sqlx::query_as::<_, Release>(
        "SELECT id, version, url, signature, notes, published_at FROM agent_releases",
    )
    .fetch_all(&state.pool)
    .await?;
    releases.sort_by_cached_key(|release| std::cmp::Reverse(Version::parse(&release.version).ok()));
    Ok(releases)
}

/// The shape the Tauri updater expects. 204 means there is nothing to install.
async fn latest(State(state): State<AppState>) -> Result<Response, AppError> {
    let Some(release) = all_releases(&state).await?.into_iter().next() else {
        return Ok(StatusCode::NO_CONTENT.into_response());
    };
    Ok(Json(serde_json::json!({
        "version": release.version,
        "url": release.url,
        "signature": release.signature,
        "notes": release.notes,
        "pub_date": release.published_at.to_rfc3339_opts(chrono::SecondsFormat::Secs, true),
    }))
    .into_response())
}

#[derive(Serialize, sqlx::FromRow)]
struct VersionCount {
    /// Empty for agents too old to report a version.
    version: Option<String>,
    computers: i64,
}

#[derive(Serialize)]
struct ReleaseList {
    releases: Vec<Release>,
    installed: Vec<VersionCount>,
}

async fn list(_admin: SuperAdmin, State(state): State<AppState>) -> Result<Json<ReleaseList>, AppError> {
    let installed = sqlx::query_as::<_, VersionCount>(
        "SELECT agent_version AS version, COUNT(*) AS computers FROM devices
         WHERE status = 'active' GROUP BY agent_version ORDER BY computers DESC",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(ReleaseList { releases: all_releases(&state).await?, installed }))
}

#[derive(Deserialize)]
struct PublishRequest {
    version: String,
    url: String,
    signature: String,
    #[serde(default)]
    notes: String,
}

async fn publish(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Json(payload): Json<PublishRequest>,
) -> Result<(), AppError> {
    let bad = |message: &str| AppError::BadRequest(message.to_string());
    let version = Version::parse(payload.version.trim())
        .map_err(|_| bad("The version must look like 1.2.3."))?;
    let url = payload.url.trim();
    if !url.starts_with("https://") {
        return Err(bad("The download link must start with https://."));
    }
    let signature = payload.signature.trim();
    if !signature.starts_with(SIGNATURE_PREFIX) {
        return Err(bad("Paste the whole contents of the installer's .sig file."));
    }
    if let Some(newest) = all_releases(&state).await?.first() {
        if Version::parse(&newest.version).is_ok_and(|newest| version <= newest) {
            return Err(AppError::Conflict(format!(
                "The version must be higher than {}, which is already published.",
                newest.version
            )));
        }
    }

    sqlx::query("INSERT INTO agent_releases (version, url, signature, notes) VALUES ($1, $2, $3, $4)")
        .bind(version.to_string())
        .bind(url)
        .bind(signature)
        .bind(payload.notes.trim())
        .execute(&state.pool)
        .await?;
    platform::audit(&state, &admin, "release.publish", &version.to_string()).await?;
    Ok(())
}

/// Stops offering a release. Computers that already installed it keep it.
async fn withdraw(
    admin: SuperAdmin,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<(), AppError> {
    let version: Option<String> = sqlx::query_scalar("DELETE FROM agent_releases WHERE id = $1 RETURNING version")
        .bind(id)
        .fetch_optional(&state.pool)
        .await?;
    if let Some(version) = version {
        platform::audit(&state, &admin, "release.withdraw", &version).await?;
    }
    Ok(())
}
