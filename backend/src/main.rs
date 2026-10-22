mod db;
mod handlers;
mod models;

use axum::{
    routing::{delete, get, post},
    Router,
};
use std::net::SocketAddr;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;
use tracing::info;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Load environment variables from .env file
    dotenvy::dotenv().ok();

    // Initialize tracing subscriber
    tracing_subscriber::fmt::init();

    // Initialize database pool
    let pool = db::init_pool().await?;
    info!("Database connection pool initialized successfully.");

    // Configure CORS middleware
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    // Group API v1 endpoints
    let api_v1 = Router::new()
        // Heartbeat
        .route("/heartbeat", post(handlers::heartbeat_handler))
        // Telemetry — POST for Tauri client ingestion, GET for dashboard
        .route("/telemetry", post(handlers::telemetry_handler))
        .route("/telemetry", get(handlers::get_telemetry_handler))
        // Blocklist — GET for Tauri client (Vec<String>), entries sub-path for dashboard
        .route("/blocklist", get(handlers::blocklist_handler))
        .route("/blocklist/entries", get(handlers::get_blocklist_handler))
        .route("/blocklist/entries", post(handlers::add_blocklist_handler))
        .route(
            "/blocklist/entries/:id",
            delete(handlers::delete_blocklist_handler),
        );

    // Construct application router
    let app = Router::new()
        .nest("/api/v1", api_v1)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(pool);

    // Bind server address dynamically from PORT env var (default: 3000)
    let port = std::env::var("PORT")
        .unwrap_or_else(|_| "3000".to_string())
        .parse::<u16>()
        .expect("PORT must be a valid number");

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    info!("Server listening on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;

    // Serve with graceful shutdown listener
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

/// Listens for termination signals to initiate a graceful shutdown
async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("Failed to install Ctrl+C handler");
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
