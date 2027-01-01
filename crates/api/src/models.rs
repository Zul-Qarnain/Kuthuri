use kuthuri_core::{ListingKind, ListingStatus, PropertyType, Role};
use serde::Serialize;
use sqlx::{sqlite::SqliteRow, Row, SqlitePool};

use crate::error::ApiError;

/// SELECT fragment shared by all listing queries; joins the owner so the
/// API can embed `owner: {id, name, verified}`.
pub const LISTING_SELECT: &str = "SELECT l.id, l.owner_id, l.title, l.kind, l.property_type, \
    l.price_bdt, l.area, l.address, l.beds, l.baths, l.size_sqft, l.description, \
    l.amenities_json, l.images_json, l.lat, l.lng, l.status, l.created_at, \
    u.name AS owner_name, u.verified AS owner_verified \
    FROM listings l JOIN users u ON u.id = l.owner_id";

#[derive(Debug, Clone, Serialize)]
pub struct OwnerDto {
    pub id: String,
    pub name: String,
    pub verified: bool,
}

/// Exact listing shape returned by the API.
#[derive(Debug, Clone, Serialize)]
pub struct ListingDto {
    pub id: String,
    pub title: String,
    pub kind: ListingKind,
    pub property_type: PropertyType,
    pub price_bdt: i64,
    pub area: String,
    pub address: Option<String>,
    pub beds: i64,
    pub baths: i64,
    pub size_sqft: Option<i64>,
    pub description: String,
    pub amenities: Vec<String>,
    pub images: Vec<String>,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub status: ListingStatus,
    pub owner: OwnerDto,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct UserDto {
    pub id: String,
    pub phone: String,
    pub name: String,
    pub roles: Vec<Role>,
    pub verified: bool,
}

/// `{items: [...]}` envelope for non-paginated list endpoints.
#[derive(Debug, Serialize)]
pub struct ItemsResponse<T> {
    pub items: Vec<T>,
}

/// Paginated envelope for `GET /listings`.
#[derive(Debug, Serialize)]
pub struct ListResponse<T> {
    pub items: Vec<T>,
    pub total: u64,
    pub page: u32,
    pub per_page: u32,
}

/// A dynamically built query bind value.
#[derive(Debug, Clone)]
pub enum Bind {
    Str(String),
    I64(i64),
    F64(f64),
}

/// Binds an owned list of values to a runtime-built SQLx query, in order.
pub fn apply_binds<'q>(
    mut query: sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments<'q>>,
    binds: Vec<Bind>,
) -> sqlx::query::Query<'q, sqlx::Sqlite, sqlx::sqlite::SqliteArguments<'q>> {
    for bind in binds {
        query = match bind {
            Bind::Str(s) => query.bind(s),
            Bind::I64(i) => query.bind(i),
            Bind::F64(f) => query.bind(f),
        };
    }
    query
}

fn parse_enum<T: std::str::FromStr>(value: &str, what: &str) -> Result<T, ApiError>
where
    T::Err: std::fmt::Display,
{
    value
        .parse()
        .map_err(|e| ApiError::internal(format!("parse {what}"), e))
}

pub fn row_to_listing(row: &SqliteRow) -> Result<ListingDto, ApiError> {
    let amenities_json: String = row.try_get("amenities_json")?;
    let images_json: String = row.try_get("images_json")?;
    let amenities: Vec<String> = serde_json::from_str(&amenities_json)
        .map_err(|e| ApiError::internal("parse amenities_json", e))?;
    let images: Vec<String> = serde_json::from_str(&images_json)
        .map_err(|e| ApiError::internal("parse images_json", e))?;
    let kind: String = row.try_get("kind")?;
    let property_type: String = row.try_get("property_type")?;
    let status: String = row.try_get("status")?;
    Ok(ListingDto {
        id: row.try_get("id")?,
        title: row.try_get("title")?,
        kind: parse_enum(&kind, "listing kind")?,
        property_type: parse_enum(&property_type, "property type")?,
        price_bdt: row.try_get("price_bdt")?,
        area: row.try_get("area")?,
        address: row.try_get("address")?,
        beds: row.try_get("beds")?,
        baths: row.try_get("baths")?,
        size_sqft: row.try_get("size_sqft")?,
        description: row.try_get("description")?,
        amenities,
        images,
        lat: row.try_get("lat")?,
        lng: row.try_get("lng")?,
        status: parse_enum(&status, "listing status")?,
        owner: OwnerDto {
            id: row.try_get("owner_id")?,
            name: row.try_get("owner_name")?,
            verified: row.try_get::<i64, _>("owner_verified")? != 0,
        },
        created_at: row.try_get("created_at")?,
    })
}

pub async fn load_listing(pool: &SqlitePool, id: &str) -> Result<Option<ListingDto>, ApiError> {
    let row = sqlx::query(&format!("{LISTING_SELECT} WHERE l.id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await?;
    row.as_ref().map(row_to_listing).transpose()
}

pub async fn load_roles(pool: &SqlitePool, user_id: &str) -> Result<Vec<Role>, ApiError> {
    let rows = sqlx::query("SELECT role FROM user_roles WHERE user_id = ?")
        .bind(user_id)
        .fetch_all(pool)
        .await?;
    rows.iter()
        .map(|row| {
            let role: String = row.try_get("role")?;
            parse_enum(&role, "user role")
        })
        .collect()
}

/// Builds a [`UserDto`] from a `users` row (needs `id, phone, name, verified`).
pub async fn user_from_row(pool: &SqlitePool, row: &SqliteRow) -> Result<UserDto, ApiError> {
    let id: String = row.try_get("id")?;
    Ok(UserDto {
        id: id.clone(),
        phone: row.try_get("phone")?,
        name: row.try_get("name")?,
        roles: load_roles(pool, &id).await?,
        verified: row.try_get::<i64, _>("verified")? != 0,
    })
}

pub async fn load_user(pool: &SqlitePool, id: &str) -> Result<Option<UserDto>, ApiError> {
    let row = sqlx::query("SELECT id, phone, name, verified FROM users WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(row) => Ok(Some(user_from_row(pool, &row).await?)),
        None => Ok(None),
    }
}

pub async fn load_user_by_phone(
    pool: &SqlitePool,
    phone: &str,
) -> Result<Option<UserDto>, ApiError> {
    let row = sqlx::query("SELECT id, phone, name, verified FROM users WHERE phone = ?")
        .bind(phone)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(row) => Ok(Some(user_from_row(pool, &row).await?)),
        None => Ok(None),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct ConversationDto {
    pub id: String,
    pub listing_id: String,
    pub customer_id: String,
    pub owner_id: String,
    pub created_at: String,
}

pub fn row_to_conversation(row: &SqliteRow) -> Result<ConversationDto, ApiError> {
    Ok(ConversationDto {
        id: row.try_get("id")?,
        listing_id: row.try_get("listing_id")?,
        customer_id: row.try_get("customer_id")?,
        owner_id: row.try_get("owner_id")?,
        created_at: row.try_get("created_at")?,
    })
}

#[derive(Debug, Clone, Serialize)]
pub struct ViewingDto {
    pub id: String,
    pub listing_id: String,
    pub customer_id: String,
    pub preferred_at: String,
    pub message: Option<String>,
    pub status: String,
    pub created_at: String,
}

pub fn row_to_viewing(row: &SqliteRow) -> Result<ViewingDto, ApiError> {
    Ok(ViewingDto {
        id: row.try_get("id")?,
        listing_id: row.try_get("listing_id")?,
        customer_id: row.try_get("customer_id")?,
        preferred_at: row.try_get("preferred_at")?,
        message: row.try_get("message")?,
        status: row.try_get("status")?,
        created_at: row.try_get("created_at")?,
    })
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageDto {
    pub id: String,
    pub conversation_id: String,
    pub sender_id: String,
    pub body: String,
    pub created_at: String,
}

pub fn row_to_message(row: &SqliteRow) -> Result<MessageDto, ApiError> {
    Ok(MessageDto {
        id: row.try_get("id")?,
        conversation_id: row.try_get("conversation_id")?,
        sender_id: row.try_get("sender_id")?,
        body: row.try_get("body")?,
        created_at: row.try_get("created_at")?,
    })
}
