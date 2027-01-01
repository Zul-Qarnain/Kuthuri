use std::env;

/// Runtime configuration, loaded from environment variables.
#[derive(Debug, Clone)]
pub struct Config {
    pub port: u16,
    pub database_url: String,
    pub jwt_secret: String,
    pub dev_otp: bool,
    pub cors_origins: Vec<String>,
}

/// Development fallback secret. Never use in production.
pub const DEFAULT_JWT_SECRET: &str = "kuthuri-dev-insecure-secret-change-me";

impl Config {
    pub fn from_env() -> Self {
        let port = env::var("PORT")
            .ok()
            .and_then(|p| p.parse().ok())
            .unwrap_or(8080);
        let database_url =
            env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://kuthuri.db?mode=rwc".to_string());
        let jwt_secret =
            env::var("KUTHURI_JWT_SECRET").unwrap_or_else(|_| DEFAULT_JWT_SECRET.to_string());
        if jwt_secret == DEFAULT_JWT_SECRET {
            eprintln!(
                "warning: KUTHURI_JWT_SECRET is unset or still the public dev default; \
                 JWTs are signed with a publicly known secret. Set KUTHURI_JWT_SECRET."
            );
        }
        let dev_otp = env::var("KUTHURI_DEV_OTP")
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
        let cors_origins = match env::var("KUTHURI_CORS_ORIGINS") {
            Ok(list) => list
                .split(',')
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .collect(),
            Err(_) => default_cors_origins(),
        };
        Self {
            port,
            database_url,
            jwt_secret,
            dev_otp,
            cors_origins,
        }
    }
}

fn default_cors_origins() -> Vec<String> {
    [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:4173",
        "http://localhost:8080",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:4173",
        "http://127.0.0.1:8080",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect()
}
