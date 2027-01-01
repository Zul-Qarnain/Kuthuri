use sqlx::SqlitePool;

use crate::error::ApiError;

/// SQLite schema, embedded from the repo-level `db/migrations` directory and
/// applied idempotently at startup (every statement uses IF NOT EXISTS).
pub const SCHEMA_SQL: &str = include_str!("../../../db/migrations/0001_init.sql");

pub async fn migrate(pool: &SqlitePool) -> Result<(), ApiError> {
    sqlx::raw_sql(SCHEMA_SQL)
        .execute(pool)
        .await
        .map_err(|e| ApiError::internal("run migrations", e))?;
    Ok(())
}
