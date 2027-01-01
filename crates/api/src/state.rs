use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
    SqlitePool,
};

use crate::{config::Config, db, error::ApiError, seed};

/// Shared application state available to all handlers and extractors.
#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
    pub config: Config,
}

impl AppState {
    /// Opens the database, runs migrations and seeds demo data when the
    /// users table is empty.
    pub async fn connect(config: Config) -> Result<Self, ApiError> {
        let options = connect_options(&config.database_url)?;
        let pool = SqlitePoolOptions::new()
            .max_connections(5)
            .connect_with(options)
            .await
            .map_err(|e| ApiError::internal("connect database", e))?;
        db::migrate(&pool).await?;
        seed::seed_if_empty(&pool).await?;
        Ok(Self { db: pool, config })
    }
}

fn connect_options(database_url: &str) -> Result<SqliteConnectOptions, ApiError> {
    let url = normalize_database_url(database_url);
    let mut options: SqliteConnectOptions = url
        .parse()
        .map_err(|e| ApiError::internal("parse DATABASE_URL", e))?;
    options = options.foreign_keys(true);
    if !url.contains(":memory:") {
        options = options.journal_mode(SqliteJournalMode::Wal);
    }
    Ok(options)
}

/// Accepts `sqlite://...` URLs as-is, maps `:memory:` to sqlx's in-memory
/// URL, and treats a plain file path as `sqlite://<path>?mode=rwc`.
pub fn normalize_database_url(url: &str) -> String {
    if url == ":memory:" {
        "sqlite::memory:".to_string()
    } else if url.contains("://") || url.starts_with("sqlite:") {
        url.to_string()
    } else {
        format!("sqlite://{url}?mode=rwc")
    }
}

#[cfg(test)]
mod tests {
    use super::normalize_database_url;

    #[test]
    fn database_url_normalization() {
        assert_eq!(
            normalize_database_url("sqlite://kuthuri.db?mode=rwc"),
            "sqlite://kuthuri.db?mode=rwc"
        );
        assert_eq!(
            normalize_database_url("kuthuri.db"),
            "sqlite://kuthuri.db?mode=rwc"
        );
        assert_eq!(normalize_database_url(":memory:"), "sqlite::memory:");
        assert_eq!(normalize_database_url("sqlite::memory:"), "sqlite::memory:");
    }
}
