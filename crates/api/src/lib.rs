pub mod admin;
pub mod auth;
pub mod config;
pub mod conversations;
pub mod db;
pub mod error;
pub mod favorites;
pub mod listings;
pub mod models;
pub mod seed;
pub mod state;
pub mod util;
pub mod viewings;

use axum::{
    http::{header, HeaderValue, Method},
    response::Json,
    routing::get,
    Router,
};
use tower_http::cors::{AllowOrigin, CorsLayer};

use crate::{config::Config, state::AppState};

/// `GET /health` (mounted at both `/health` and `/api/v1/health`).
async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({"status": "ok", "version": "0.1.0"}))
}

/// Builds the full HTTP application. Exposed for integration tests; `main.rs`
/// uses the same function to serve.
pub fn build_app(state: AppState) -> Router {
    let api = Router::new()
        .route("/health", get(health))
        .merge(auth::router())
        .merge(listings::router())
        .merge(favorites::router())
        .merge(viewings::router())
        .merge(conversations::router())
        .merge(admin::router());

    Router::new()
        .route("/health", get(health))
        .nest("/api/v1", api)
        .layer(cors_layer(&state.config))
        .layer(tower_http::trace::TraceLayer::new_for_http())
        .with_state(state)
}

/// CORS: configured origins plus any localhost/127.0.0.1 origin (any port) for
/// local frontend dev servers.
fn cors_layer(config: &Config) -> CorsLayer {
    let allowed: Vec<String> = config.cors_origins.clone();
    CorsLayer::new()
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE])
        .allow_origin(AllowOrigin::predicate(move |origin: &HeaderValue, _| {
            let Ok(origin) = origin.to_str() else {
                return false;
            };
            if allowed.iter().any(|allowed| allowed == origin) {
                return true;
            }
            let host = origin
                .strip_prefix("http://")
                .or_else(|| origin.strip_prefix("https://"))
                .and_then(|rest| rest.split([':', '/']).next());
            matches!(host, Some("localhost" | "127.0.0.1"))
        }))
}
