use crate::config::Config;
use sqlx::PgPool;

/// Shared application state injected into every handler via `State<AppState>`.
#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Config,
}
