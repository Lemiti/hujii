use std::env;

/// Reads all configuration from environment variables once at startup.
/// Panics on a missing *required* secret rather than silently using an
/// insecure default — v1's `db.rs` fell back to a hardcoded connection
/// string, which must not happen for JWT/payment secrets.
#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub jwt_secret: String,
    pub public_dashboard_origin: String,
    pub cloudinary_cloud_name: String,
    pub cloudinary_api_key: String,
    pub cloudinary_api_secret: String,
    pub chapa_secret_key: Option<String>,
    pub santimpay_secret_key: Option<String>,
}

impl Config {
    pub fn from_env() -> Self {
        Config {
            database_url: env::var("DATABASE_URL")
                .expect("DATABASE_URL must be set (see backend/.env.example)"),
            jwt_secret: env::var("JWT_SECRET").expect("JWT_SECRET must be set"),
            public_dashboard_origin: env::var("PUBLIC_DASHBOARD_ORIGIN")
                .unwrap_or_else(|_| "http://localhost:5173".to_string()),
            cloudinary_cloud_name: env::var("CLOUDINARY_CLOUD_NAME").unwrap_or_default(),
            cloudinary_api_key: env::var("CLOUDINARY_API_KEY").unwrap_or_default(),
            cloudinary_api_secret: env::var("CLOUDINARY_API_SECRET").unwrap_or_default(),
            chapa_secret_key: env::var("CHAPA_SECRET_KEY").ok(),
            santimpay_secret_key: env::var("SANTIMPAY_SECRET_KEY").ok(),
        }
    }
}
