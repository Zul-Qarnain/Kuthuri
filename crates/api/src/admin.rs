use axum::{
    extract::{rejection::QueryRejection, FromRequestParts, Path, Query, State},
    http::request::Parts,
    routing::{get, post},
    Json, Router,
};
use kuthuri_core::{transition, ListingStatus};
use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::{
    auth::authenticate,
    error::ApiError,
    models::{
        load_listing, row_to_listing, user_from_row, ItemsResponse, ListingDto, UserDto,
        LISTING_SELECT,
    },
    state::AppState,
    util::now_rfc3339,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/admin/stats", get(admin_stats))
        .route("/admin/listings", get(admin_listings))
        .route("/admin/listings/{id}/approve", post(admin_approve))
        .route("/admin/listings/{id}/reject", post(admin_reject))
        .route("/admin/users", get(admin_users))
}

/// Extractor requiring the admin role.
pub struct AdminUser(pub UserDto);

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let user = authenticate(&parts.headers, state).await?;
        if !user.roles.iter().any(|r| r.is_admin()) {
            return Err(ApiError::forbidden("admin role required"));
        }
        Ok(AdminUser(user))
    }
}

// ---------------------------------------------------------------------------
// GET /admin/stats
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
pub struct AdminStats {
    pub users: i64,
    pub listings_total: i64,
    pub listings_pending: i64,
    pub listings_published: i64,
    pub viewings: i64,
    pub conversations: i64,
}

async fn count(pool: &sqlx::SqlitePool, sql: &str) -> Result<i64, ApiError> {
    let row = sqlx::query(sql).fetch_one(pool).await?;
    Ok(row.try_get(0)?)
}

async fn admin_stats(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> Result<Json<AdminStats>, ApiError> {
    let db = &state.db;
    Ok(Json(AdminStats {
        users: count(db, "SELECT COUNT(*) FROM users").await?,
        listings_total: count(db, "SELECT COUNT(*) FROM listings").await?,
        listings_pending: count(db, "SELECT COUNT(*) FROM listings WHERE status = 'pending'")
            .await?,
        listings_published: count(
            db,
            "SELECT COUNT(*) FROM listings WHERE status = 'published'",
        )
        .await?,
        viewings: count(db, "SELECT COUNT(*) FROM viewings").await?,
        conversations: count(db, "SELECT COUNT(*) FROM conversations").await?,
    }))
}

// ---------------------------------------------------------------------------
// GET /admin/listings
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct AdminListQuery {
    pub status: Option<ListingStatus>,
}

async fn admin_listings(
    State(state): State<AppState>,
    _admin: AdminUser,
    payload: Result<Query<AdminListQuery>, QueryRejection>,
) -> Result<Json<ItemsResponse<ListingDto>>, ApiError> {
    let Query(q) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let rows = match q.status {
        Some(status) => {
            sqlx::query(&format!(
                "{LISTING_SELECT} WHERE l.status = ? ORDER BY l.created_at DESC"
            ))
            .bind(status.as_str())
            .fetch_all(&state.db)
            .await?
        }
        None => {
            sqlx::query(&format!("{LISTING_SELECT} ORDER BY l.created_at DESC"))
                .fetch_all(&state.db)
                .await?
        }
    };
    let items: Vec<ListingDto> = rows.iter().map(row_to_listing).collect::<Result<_, _>>()?;
    Ok(Json(ItemsResponse { items }))
}

// ---------------------------------------------------------------------------
// POST /admin/listings/:id/approve | /reject
// ---------------------------------------------------------------------------

async fn admin_approve(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<String>,
) -> Result<Json<ListingDto>, ApiError> {
    moderate_listing(state, id, ListingStatus::Published).await
}

async fn admin_reject(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<String>,
) -> Result<Json<ListingDto>, ApiError> {
    moderate_listing(state, id, ListingStatus::Rejected).await
}

async fn moderate_listing(
    state: AppState,
    id: String,
    target: ListingStatus,
) -> Result<Json<ListingDto>, ApiError> {
    let mut listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    transition(listing.status, target, listing.kind)
        .map_err(|e| ApiError::conflict(e.to_string()))?;
    sqlx::query("UPDATE listings SET status = ?, updated_at = ? WHERE id = ?")
        .bind(target.as_str())
        .bind(now_rfc3339())
        .bind(&id)
        .execute(&state.db)
        .await?;
    listing.status = target;
    Ok(Json(listing))
}

// ---------------------------------------------------------------------------
// GET /admin/users
// ---------------------------------------------------------------------------

async fn admin_users(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> Result<Json<ItemsResponse<UserDto>>, ApiError> {
    let rows = sqlx::query("SELECT id, phone, name, verified FROM users ORDER BY created_at ASC")
        .fetch_all(&state.db)
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in &rows {
        items.push(user_from_row(&state.db, row).await?);
    }
    Ok(Json(ItemsResponse { items }))
}
