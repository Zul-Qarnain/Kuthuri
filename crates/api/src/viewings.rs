use axum::{
    extract::{rejection::JsonRejection, Path, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::ApiError,
    models::{load_listing, row_to_viewing, ItemsResponse, ViewingDto},
    state::AppState,
    util::{now_rfc3339, rfc3339},
};
use kuthuri_core::ListingStatus;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/listings/{id}/viewings", post(create_viewing))
        .route("/viewings", get(list_viewings))
}

#[derive(Debug, Deserialize)]
pub struct CreateViewingBody {
    pub preferred_at: String,
    pub message: Option<String>,
}

async fn create_viewing(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    payload: Result<Json<CreateViewingBody>, JsonRejection>,
) -> Result<(StatusCode, Json<ViewingDto>), ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let preferred = DateTime::parse_from_rfc3339(&body.preferred_at).map_err(|_| {
        ApiError::validation(
            "preferred_at must be an RFC3339 timestamp (e.g. 2025-06-01T10:00:00Z)",
        )
    })?;
    let listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    // Viewings are for published listings, or the owner's own listings.
    if listing.status != ListingStatus::Published && listing.owner.id != user.0.id {
        return Err(ApiError::not_found("listing not found"));
    }

    let viewing_id = Uuid::new_v4().to_string();
    let preferred_at = rfc3339(preferred.with_timezone(&Utc));
    let created_at = now_rfc3339();
    sqlx::query(
        "INSERT INTO viewings (id, listing_id, customer_id, preferred_at, message, status, created_at) \
         VALUES (?, ?, ?, ?, ?, 'requested', ?)",
    )
    .bind(&viewing_id)
    .bind(&id)
    .bind(&user.0.id)
    .bind(&preferred_at)
    .bind(&body.message)
    .bind(&created_at)
    .execute(&state.db)
    .await?;

    Ok((
        StatusCode::CREATED,
        Json(ViewingDto {
            id: viewing_id,
            listing_id: id,
            customer_id: user.0.id,
            preferred_at,
            message: body.message,
            status: "requested".to_string(),
            created_at,
        }),
    ))
}

/// One viewing enriched with listing title, counterpart name and the
/// requesting user's role in it.
#[derive(Debug, Serialize)]
pub struct ViewingListItem {
    #[serde(flatten)]
    pub viewing: ViewingDto,
    pub listing_title: String,
    pub counterpart_name: String,
    pub role_in_viewing: String,
}

async fn list_viewings(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<ItemsResponse<ViewingListItem>>, ApiError> {
    // Viewings where I am the customer.
    let as_customer = sqlx::query(
        "SELECT v.*, l.title AS listing_title, o.name AS counterpart_name \
         FROM viewings v \
         JOIN listings l ON l.id = v.listing_id \
         JOIN users o ON o.id = l.owner_id \
         WHERE v.customer_id = ? ORDER BY v.created_at DESC",
    )
    .bind(&user.0.id)
    .fetch_all(&state.db)
    .await?;
    // Viewings incoming to listings I own.
    let as_owner = sqlx::query(
        "SELECT v.*, l.title AS listing_title, c.name AS counterpart_name \
         FROM viewings v \
         JOIN listings l ON l.id = v.listing_id \
         JOIN users c ON c.id = v.customer_id \
         WHERE l.owner_id = ? ORDER BY v.created_at DESC",
    )
    .bind(&user.0.id)
    .fetch_all(&state.db)
    .await?;

    let mut items = Vec::with_capacity(as_customer.len() + as_owner.len());
    for row in &as_customer {
        items.push(ViewingListItem {
            viewing: row_to_viewing(row)?,
            listing_title: row.try_get("listing_title")?,
            counterpart_name: row.try_get("counterpart_name")?,
            role_in_viewing: "customer".to_string(),
        });
    }
    for row in &as_owner {
        items.push(ViewingListItem {
            viewing: row_to_viewing(row)?,
            listing_title: row.try_get("listing_title")?,
            counterpart_name: row.try_get("counterpart_name")?,
            role_in_viewing: "owner".to_string(),
        });
    }
    Ok(Json(ItemsResponse { items }))
}
