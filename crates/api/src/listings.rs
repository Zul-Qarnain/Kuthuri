use axum::{
    extract::{
        rejection::{JsonRejection, QueryRejection},
        Path, Query, State,
    },
    http::{HeaderMap, StatusCode},
    routing::get,
    Json, Router,
};
use kuthuri_core::validation::{
    check_area, check_baths, check_beds, check_description, check_images, check_lat_lng,
    check_price, check_title,
};
use kuthuri_core::{
    can_transition, haversine_km, ListingKind, ListingStatus, NewListingInput, PropertyType,
    SearchFilter,
};
use serde::Deserialize;
use sqlx::Row;
use uuid::Uuid;

use crate::{
    auth::{authenticate_optional, AuthUser},
    error::ApiError,
    models::{
        apply_binds, load_listing, row_to_listing, Bind, ItemsResponse, ListResponse, ListingDto,
        LISTING_SELECT,
    },
    state::AppState,
    util::now_rfc3339,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/listings", get(list_listings).post(create_listing))
        .route(
            "/listings/{id}",
            get(get_listing)
                .patch(update_listing)
                .delete(delete_listing),
        )
        .route("/me/listings", get(my_listings))
}

// ---------------------------------------------------------------------------
// GET /listings
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub kind: Option<ListingKind>,
    pub area: Option<String>,
    pub q: Option<String>,
    pub min_price: Option<u64>,
    pub max_price: Option<u64>,
    pub beds: Option<u32>,
    pub property_type: Option<PropertyType>,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub radius_km: Option<f64>,
    pub page: Option<u32>,
    pub per_page: Option<u32>,
}

async fn list_listings(
    State(state): State<AppState>,
    payload: Result<Query<ListQuery>, QueryRejection>,
) -> Result<Json<ListResponse<ListingDto>>, ApiError> {
    let Query(q) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let mut filter = SearchFilter {
        kind: q.kind,
        area: q.area,
        q: q.q,
        min_price: q.min_price,
        max_price: q.max_price,
        beds: q.beds,
        property_type: q.property_type,
        lat: q.lat,
        lng: q.lng,
        radius_km: q.radius_km,
        page: q.page.unwrap_or(1),
        per_page: q.per_page.unwrap_or(20),
    };
    filter
        .validate()
        .map_err(|errors| ApiError::validation(errors.join("; ")))?;

    // Public search only ever returns published listings.
    let mut where_clause = String::from(" WHERE l.status = 'published'");
    let mut binds: Vec<Bind> = Vec::new();
    if let Some(kind) = filter.kind {
        where_clause.push_str(" AND l.kind = ?");
        binds.push(Bind::Str(kind.as_str().to_string()));
    }
    if let Some(area) = &filter.area {
        where_clause.push_str(" AND LOWER(l.area) LIKE ?");
        binds.push(Bind::Str(format!("%{}%", area.to_lowercase())));
    }
    if let Some(q) = &filter.q {
        where_clause.push_str(
            " AND (LOWER(l.title) LIKE ? OR LOWER(l.area) LIKE ? OR LOWER(l.description) LIKE ?)",
        );
        let like = format!("%{}%", q.to_lowercase());
        binds.push(Bind::Str(like.clone()));
        binds.push(Bind::Str(like.clone()));
        binds.push(Bind::Str(like));
    }
    if let Some(min) = filter.min_price {
        where_clause.push_str(" AND l.price_bdt >= ?");
        binds.push(Bind::I64(min as i64));
    }
    if let Some(max) = filter.max_price {
        where_clause.push_str(" AND l.price_bdt <= ?");
        binds.push(Bind::I64(max as i64));
    }
    if let Some(beds) = filter.beds {
        where_clause.push_str(" AND l.beds >= ?");
        binds.push(Bind::I64(beds as i64));
    }
    if let Some(property_type) = filter.property_type {
        where_clause.push_str(" AND l.property_type = ?");
        binds.push(Bind::Str(property_type.as_str().to_string()));
    }

    let response = if filter.is_geo() {
        // Geo search: SQLite has no geo functions, so candidates matching the
        // SQL filters above are fetched, filtered by the haversine distance in
        // app code, and paginated in app code as well — this keeps `total`
        // correct. (Production Postgres uses ST_DWithin; see db/README.md.)
        let (lat, lng, radius) = (
            filter.lat.expect("validated geo filter"),
            filter.lng.expect("validated geo filter"),
            filter.radius_km.expect("validated geo filter"),
        );
        let sql = format!("{LISTING_SELECT}{where_clause} ORDER BY l.created_at DESC");
        let rows = apply_binds(sqlx::query(&sql), binds)
            .fetch_all(&state.db)
            .await?;
        let mut items: Vec<ListingDto> =
            rows.iter().map(row_to_listing).collect::<Result<_, _>>()?;
        items.retain(|listing| match (listing.lat, listing.lng) {
            (Some(la), Some(ln)) => haversine_km(lat, lng, la, ln) <= radius,
            _ => false,
        });
        let total = items.len() as u64;
        let page_items = items
            .into_iter()
            .skip(filter.offset() as usize)
            .take(filter.per_page as usize)
            .collect();
        ListResponse {
            items: page_items,
            total,
            page: filter.page,
            per_page: filter.per_page,
        }
    } else {
        let count_sql = format!("SELECT COUNT(*) FROM listings l{where_clause}");
        let count_row = apply_binds(sqlx::query(&count_sql), binds.clone())
            .fetch_one(&state.db)
            .await?;
        let total: i64 = count_row.try_get(0)?;
        let sql =
            format!("{LISTING_SELECT}{where_clause} ORDER BY l.created_at DESC LIMIT ? OFFSET ?");
        let mut page_binds = binds;
        page_binds.push(Bind::I64(i64::from(filter.per_page)));
        page_binds.push(Bind::I64(i64::from(filter.offset())));
        let rows = apply_binds(sqlx::query(&sql), page_binds)
            .fetch_all(&state.db)
            .await?;
        let items: Vec<ListingDto> = rows.iter().map(row_to_listing).collect::<Result<_, _>>()?;
        ListResponse {
            items,
            total: total as u64,
            page: filter.page,
            per_page: filter.per_page,
        }
    };
    Ok(Json(response))
}

// ---------------------------------------------------------------------------
// GET /listings/:id
// ---------------------------------------------------------------------------

async fn get_listing(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<ListingDto>, ApiError> {
    let listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    if listing.status != ListingStatus::Published {
        // Non-public listing: only the owner or an admin (with a valid Bearer
        // token) may see it; everyone else gets a 404.
        let allowed = match authenticate_optional(&headers, &state).await {
            Some(user) => user.id == listing.owner.id || user.roles.iter().any(|r| r.is_admin()),
            None => false,
        };
        if !allowed {
            return Err(ApiError::not_found("listing not found"));
        }
    }
    Ok(Json(listing))
}

// ---------------------------------------------------------------------------
// POST /listings
// ---------------------------------------------------------------------------

async fn create_listing(
    State(state): State<AppState>,
    user: AuthUser,
    payload: Result<Json<NewListingInput>, JsonRejection>,
) -> Result<(StatusCode, Json<ListingDto>), ApiError> {
    if !user.0.roles.iter().any(|r| r.can_create_listing()) {
        return Err(ApiError::forbidden(
            "only homeowners or admins can create listings",
        ));
    }
    let Json(input) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    input.validate().map_err(|errors| {
        ApiError::validation(
            errors
                .iter()
                .map(ToString::to_string)
                .collect::<Vec<_>>()
                .join("; "),
        )
    })?;

    let id = Uuid::new_v4().to_string();
    let now = now_rfc3339();
    let amenities = input.amenities.clone().unwrap_or_default();
    let images = input.images.clone().unwrap_or_default();
    sqlx::query(
        "INSERT INTO listings (id, owner_id, title, kind, property_type, price_bdt, area, address, \
         beds, baths, size_sqft, description, amenities_json, images_json, lat, lng, status, \
         created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)",
    )
    .bind(&id)
    .bind(&user.0.id)
    .bind(&input.title)
    .bind(input.kind.as_str())
    .bind(input.property_type.as_str())
    .bind(input.price_bdt as i64)
    .bind(&input.area)
    .bind(&input.address)
    .bind(i64::from(input.beds))
    .bind(i64::from(input.baths))
    .bind(input.size_sqft.map(|s| s as i64))
    .bind(input.description.clone().unwrap_or_default())
    .bind(
        serde_json::to_string(&amenities)
            .map_err(|e| ApiError::internal("serialize amenities", e))?,
    )
    .bind(
        serde_json::to_string(&images)
            .map_err(|e| ApiError::internal("serialize images", e))?,
    )
    .bind(input.lat)
    .bind(input.lng)
    .bind(&now)
    .bind(&now)
    .execute(&state.db)
    .await?;

    let listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::internal("reload listing", "listing missing after insert"))?;
    Ok((StatusCode::CREATED, Json(listing)))
}

// ---------------------------------------------------------------------------
// PATCH /listings/:id
// ---------------------------------------------------------------------------

/// Partial update payload. Every field is optional; only present fields are
/// validated and applied. `address`/`size_sqft`/`lat`/`lng` cannot be cleared
/// to null through PATCH (MVP simplification).
#[derive(Debug, Deserialize, Default)]
pub struct PatchListingInput {
    pub title: Option<String>,
    pub kind: Option<ListingKind>,
    pub property_type: Option<PropertyType>,
    pub price_bdt: Option<u64>,
    pub area: Option<String>,
    pub address: Option<String>,
    pub beds: Option<u32>,
    pub baths: Option<u32>,
    pub size_sqft: Option<u64>,
    pub description: Option<String>,
    pub amenities: Option<Vec<String>>,
    pub images: Option<Vec<String>>,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub status: Option<ListingStatus>,
}

async fn update_listing(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    payload: Result<Json<PatchListingInput>, JsonRejection>,
) -> Result<Json<ListingDto>, ApiError> {
    let listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    let is_admin = user.0.roles.iter().any(|r| r.is_admin());
    if listing.owner.id != user.0.id && !is_admin {
        return Err(ApiError::forbidden("not your listing"));
    }
    let Json(patch) = payload.map_err(|e| ApiError::validation(e.body_text()))?;

    // Validate every present field with the shared core rules.
    let mut errors = Vec::new();
    let mut push = |result: Result<(), kuthuri_core::FieldError>| {
        if let Err(e) = result {
            errors.push(e);
        }
    };
    if let Some(title) = &patch.title {
        push(check_title(title));
    }
    if let Some(price) = patch.price_bdt {
        push(check_price(price));
    }
    if let Some(beds) = patch.beds {
        push(check_beds(beds));
    }
    if let Some(baths) = patch.baths {
        push(check_baths(baths));
    }
    if let Some(size) = patch.size_sqft {
        push(kuthuri_core::validation::check_size_sqft(Some(size)));
    }
    if let Some(area) = &patch.area {
        push(check_area(area));
    }
    if let Some(description) = &patch.description {
        push(check_description(Some(description)));
    }
    if let Some(amenities) = &patch.amenities {
        push(kuthuri_core::validation::check_amenities(Some(amenities)));
    }
    if let Some(images) = &patch.images {
        push(check_images(Some(images)));
    }
    push(check_lat_lng(patch.lat, patch.lng));
    if !errors.is_empty() {
        return Err(ApiError::validation(
            errors
                .iter()
                .map(ToString::to_string)
                .collect::<Vec<_>>()
                .join("; "),
        ));
    }

    // Status changes go through the core lifecycle. Owners may only move a
    // listing to archived/rented/sold (kind-appropriate); admins may perform
    // any valid transition. Editing other fields of a published listing keeps
    // it published (MVP simplification).
    let mut new_status = None;
    if let Some(status) = patch.status {
        if status != listing.status {
            let kind = patch.kind.unwrap_or(listing.kind);
            let owner_allowed = matches!(
                status,
                ListingStatus::Archived | ListingStatus::Rented | ListingStatus::Sold
            );
            let allowed = if is_admin {
                can_transition(listing.status, status, kind)
            } else {
                owner_allowed && can_transition(listing.status, status, kind)
            };
            if !allowed {
                return Err(ApiError::conflict(format!(
                    "invalid status transition from {} to {}",
                    listing.status, status
                )));
            }
            new_status = Some(status);
        }
    }

    let mut sets: Vec<&str> = Vec::new();
    let mut binds: Vec<Bind> = Vec::new();
    if let Some(title) = patch.title {
        sets.push("title = ?");
        binds.push(Bind::Str(title));
    }
    if let Some(kind) = patch.kind {
        sets.push("kind = ?");
        binds.push(Bind::Str(kind.as_str().to_string()));
    }
    if let Some(property_type) = patch.property_type {
        sets.push("property_type = ?");
        binds.push(Bind::Str(property_type.as_str().to_string()));
    }
    if let Some(price) = patch.price_bdt {
        sets.push("price_bdt = ?");
        binds.push(Bind::I64(price as i64));
    }
    if let Some(area) = patch.area {
        sets.push("area = ?");
        binds.push(Bind::Str(area));
    }
    if let Some(address) = patch.address {
        sets.push("address = ?");
        binds.push(Bind::Str(address));
    }
    if let Some(beds) = patch.beds {
        sets.push("beds = ?");
        binds.push(Bind::I64(i64::from(beds)));
    }
    if let Some(baths) = patch.baths {
        sets.push("baths = ?");
        binds.push(Bind::I64(i64::from(baths)));
    }
    if let Some(size) = patch.size_sqft {
        sets.push("size_sqft = ?");
        binds.push(Bind::I64(size as i64));
    }
    if let Some(description) = patch.description {
        sets.push("description = ?");
        binds.push(Bind::Str(description));
    }
    if let Some(amenities) = patch.amenities {
        sets.push("amenities_json = ?");
        binds.push(Bind::Str(
            serde_json::to_string(&amenities)
                .map_err(|e| ApiError::internal("serialize amenities", e))?,
        ));
    }
    if let Some(images) = patch.images {
        sets.push("images_json = ?");
        binds.push(Bind::Str(
            serde_json::to_string(&images)
                .map_err(|e| ApiError::internal("serialize images", e))?,
        ));
    }
    if let Some(lat) = patch.lat {
        sets.push("lat = ?");
        binds.push(Bind::F64(lat));
    }
    if let Some(lng) = patch.lng {
        sets.push("lng = ?");
        binds.push(Bind::F64(lng));
    }
    if let Some(status) = new_status {
        sets.push("status = ?");
        binds.push(Bind::Str(status.as_str().to_string()));
    }
    sets.push("updated_at = ?");
    binds.push(Bind::Str(now_rfc3339()));
    binds.push(Bind::Str(id.clone()));

    let sql = format!("UPDATE listings SET {} WHERE id = ?", sets.join(", "));
    apply_binds(sqlx::query(&sql), binds)
        .execute(&state.db)
        .await?;

    let updated = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::internal("reload listing", "listing missing after update"))?;
    Ok(Json(updated))
}

// ---------------------------------------------------------------------------
// DELETE /listings/:id
// ---------------------------------------------------------------------------

async fn delete_listing(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let listing = load_listing(&state.db, &id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    let is_admin = user.0.roles.iter().any(|r| r.is_admin());
    if listing.owner.id != user.0.id && !is_admin {
        return Err(ApiError::forbidden("not your listing"));
    }
    // Hard delete; favorites/viewings/conversations/messages cascade via FKs.
    sqlx::query("DELETE FROM listings WHERE id = ?")
        .bind(&id)
        .execute(&state.db)
        .await?;
    Ok(Json(serde_json::json!({"deleted": true})))
}

// ---------------------------------------------------------------------------
// GET /me/listings
// ---------------------------------------------------------------------------

async fn my_listings(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<ItemsResponse<ListingDto>>, ApiError> {
    if !user.0.roles.iter().any(|r| r.can_create_listing()) {
        return Err(ApiError::forbidden(
            "only homeowners or admins have listings",
        ));
    }
    let rows = sqlx::query(&format!(
        "{LISTING_SELECT} WHERE l.owner_id = ? ORDER BY l.created_at DESC"
    ))
    .bind(&user.0.id)
    .fetch_all(&state.db)
    .await?;
    let items: Vec<ListingDto> = rows.iter().map(row_to_listing).collect::<Result<_, _>>()?;
    Ok(Json(ItemsResponse { items }))
}
