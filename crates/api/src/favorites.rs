use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};
use serde::Serialize;

use crate::{
    auth::AuthUser,
    error::ApiError,
    models::{load_listing, row_to_listing, ItemsResponse, ListingDto, LISTING_SELECT},
    state::AppState,
    util::now_rfc3339,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/favorites", get(list_favorites))
        .route(
            "/favorites/{listing_id}",
            post(add_favorite).delete(remove_favorite),
        )
}

#[derive(Debug, Serialize)]
pub struct FavoriteResponse {
    pub favorited: bool,
}

async fn list_favorites(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<ItemsResponse<ListingDto>>, ApiError> {
    let rows = sqlx::query(&format!(
        "{LISTING_SELECT} JOIN favorites f ON f.listing_id = l.id \
         WHERE f.user_id = ? ORDER BY f.created_at DESC"
    ))
    .bind(&user.0.id)
    .fetch_all(&state.db)
    .await?;
    let items: Vec<ListingDto> = rows.iter().map(row_to_listing).collect::<Result<_, _>>()?;
    Ok(Json(ItemsResponse { items }))
}

async fn add_favorite(
    State(state): State<AppState>,
    user: AuthUser,
    Path(listing_id): Path<String>,
) -> Result<Json<FavoriteResponse>, ApiError> {
    load_listing(&state.db, &listing_id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    // Idempotent: repeating the call keeps favorited=true.
    sqlx::query(
        "INSERT OR IGNORE INTO favorites (user_id, listing_id, created_at) VALUES (?, ?, ?)",
    )
    .bind(&user.0.id)
    .bind(&listing_id)
    .bind(now_rfc3339())
    .execute(&state.db)
    .await?;
    Ok(Json(FavoriteResponse { favorited: true }))
}

async fn remove_favorite(
    State(state): State<AppState>,
    user: AuthUser,
    Path(listing_id): Path<String>,
) -> Result<Json<FavoriteResponse>, ApiError> {
    sqlx::query("DELETE FROM favorites WHERE user_id = ? AND listing_id = ?")
        .bind(&user.0.id)
        .bind(&listing_id)
        .execute(&state.db)
        .await?;
    Ok(Json(FavoriteResponse { favorited: false }))
}
