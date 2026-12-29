mod auth;
mod billing;
mod cloudinary;
mod company;
mod company_auth;
mod config;
mod db;
mod device;
#[cfg(test)]
mod e2e_test;
mod error;
mod insights;
mod analytics;
mod media;
mod plans;
mod retention;
mod releases;
mod platform;
mod state;
mod super_admin;

use axum::{http::HeaderValue, response::Html, routing::get, Json, Router};
use state::AppState;
use std::net::SocketAddr;
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;
use tracing::info;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();

    let config = config::Config::from_env();
    let pool = db::init_pool(&config.database_url).await?;
    info!("Database connection pool initialized successfully.");

    let state = AppState { pool, config };
    retention::start(state.clone());
    let app = app(state);

    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".to_string()).parse::<u16>()?;
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    info!("Server listening on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).with_graceful_shutdown(shutdown_signal()).await?;
    Ok(())
}

fn app(state: AppState) -> Router {
    // Only the dashboard's own origin may call the authenticated company/
    // super-admin routes; device routes (the agent) are reached directly by
    // IP/hostname and don't rely on browser CORS at all.
    let cors = CorsLayer::new()
        .allow_origin(allowed_origins(&state.config.public_dashboard_origin))
        .allow_methods(tower_http::cors::Any)
        .allow_headers(tower_http::cors::Any);

    let api_v1 = Router::new()
        .nest("/auth/company", company_auth::router())
        .nest("/super", super_admin::router().merge(platform::admin_router()).merge(analytics::admin_router()).merge(releases::admin_router()))
        .nest("/agent", releases::agent_router())
        .nest("/public", platform::public_router().merge(analytics::public_router()).merge(plans::public_router()))
        .nest("/company", company::router().merge(insights::router()).merge(media::company_router()).merge(plans::router()))
        .nest("/company/billing", billing::company_router())
        .nest("/device", device::router().merge(media::device_router()))
        .nest("/webhooks", billing::webhook_router());

    // Human-readable API reference for the v2 (multi-tenant) API, compiled
    // into the binary. Kept public like the API itself, with no login.
    Router::new()
        .route("/", get(|| async { Html(include_str!("../static/index.html")) }))
        .route("/docs", get(|| async { Html(include_str!("../static/docs.html")) }))
        // For uptime checks; deliberately does not touch the database.
        .route("/health", get(|| async { Json(serde_json::json!({ "status": "ok" })) }))
        .nest("/api/v1", api_v1)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

/// `PUBLIC_DASHBOARD_ORIGIN` is one origin or several separated by commas.
/// Stray spaces and trailing slashes are forgiven, since browsers send neither.
fn allowed_origins(list: &str) -> Vec<HeaderValue> {
    let origins: Vec<HeaderValue> = list
        .split(',')
        .map(|origin| origin.trim().trim_end_matches('/'))
        .filter(|origin| !origin.is_empty())
        .map(|origin| origin.parse().expect("PUBLIC_DASHBOARD_ORIGIN has an invalid origin"))
        .collect();
    assert!(!origins.is_empty(), "PUBLIC_DASHBOARD_ORIGIN is empty");
    origins
}

#[cfg(test)]
mod tests {
    #[test]
    fn origins_are_split_and_tidied() {
        let origins = super::allowed_origins("http://localhost:5173, https://a.example/ ,");
        assert_eq!(origins, ["http://localhost:5173", "https://a.example"]);
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c().await.expect("Failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("Failed to install signal handler")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    info!("Received shutdown signal, shutting down gracefully...");
}
