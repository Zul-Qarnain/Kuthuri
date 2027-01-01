use axum::{
    extract::{rejection::JsonRejection, Path, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::ApiError,
    models::{
        load_listing, row_to_conversation, row_to_message, ConversationDto, ItemsResponse,
        MessageDto,
    },
    state::AppState,
    util::now_rfc3339,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/conversations",
            post(create_conversation).get(list_conversations),
        )
        .route(
            "/conversations/{id}/messages",
            get(list_messages).post(send_message),
        )
}

#[derive(Debug, Deserialize)]
pub struct CreateConversationBody {
    pub listing_id: String,
    pub message: String,
}

async fn create_conversation(
    State(state): State<AppState>,
    user: AuthUser,
    payload: Result<Json<CreateConversationBody>, JsonRejection>,
) -> Result<(StatusCode, Json<ConversationDto>), ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    if body.message.trim().is_empty() {
        return Err(ApiError::validation("message must not be empty"));
    }
    let listing = load_listing(&state.db, &body.listing_id)
        .await?
        .ok_or_else(|| ApiError::not_found("listing not found"))?;
    if listing.owner.id == user.0.id {
        return Err(ApiError::validation(
            "cannot start a conversation on your own listing",
        ));
    }

    // Reuse the existing conversation for (listing, customer) when present.
    let existing = sqlx::query(
        "SELECT id, listing_id, customer_id, owner_id, created_at FROM conversations \
         WHERE listing_id = ? AND customer_id = ?",
    )
    .bind(&body.listing_id)
    .bind(&user.0.id)
    .fetch_optional(&state.db)
    .await?;
    let (conversation, status) = match existing {
        Some(row) => (row_to_conversation(&row)?, StatusCode::OK),
        None => {
            let id = Uuid::new_v4().to_string();
            let created_at = now_rfc3339();
            sqlx::query(
                "INSERT INTO conversations (id, listing_id, customer_id, owner_id, created_at) \
                 VALUES (?, ?, ?, ?, ?)",
            )
            .bind(&id)
            .bind(&body.listing_id)
            .bind(&user.0.id)
            .bind(&listing.owner.id)
            .bind(&created_at)
            .execute(&state.db)
            .await?;
            (
                ConversationDto {
                    id,
                    listing_id: body.listing_id.clone(),
                    customer_id: user.0.id.clone(),
                    owner_id: listing.owner.id.clone(),
                    created_at,
                },
                StatusCode::CREATED,
            )
        }
    };

    // Append the message to the conversation.
    let message_id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(message_id)
    .bind(&conversation.id)
    .bind(&user.0.id)
    .bind(&body.message)
    .bind(now_rfc3339())
    .execute(&state.db)
    .await?;

    Ok((status, Json(conversation)))
}

#[derive(Debug, Serialize)]
pub struct ConversationListItem {
    pub id: String,
    pub listing_id: String,
    pub listing_title: String,
    pub customer_id: String,
    pub owner_id: String,
    pub counterpart_name: String,
    pub last_message: Option<String>,
    pub last_message_at: Option<String>,
    pub created_at: String,
}

async fn list_conversations(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<ItemsResponse<ConversationListItem>>, ApiError> {
    let rows = sqlx::query(
        "SELECT c.id, c.listing_id, c.customer_id, c.owner_id, c.created_at, \
                l.title AS listing_title, \
                CASE WHEN c.customer_id = ? THEN o.name ELSE cu.name END AS counterpart_name, \
                (SELECT m.body FROM messages m WHERE m.conversation_id = c.id \
                    ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message, \
                (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id \
                    ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS last_message_at \
         FROM conversations c \
         JOIN listings l ON l.id = c.listing_id \
         JOIN users o ON o.id = c.owner_id \
         JOIN users cu ON cu.id = c.customer_id \
         WHERE c.customer_id = ? OR c.owner_id = ? \
         ORDER BY last_message_at DESC",
    )
    .bind(&user.0.id)
    .bind(&user.0.id)
    .bind(&user.0.id)
    .fetch_all(&state.db)
    .await?;
    let items = rows
        .iter()
        .map(|row| {
            Ok(ConversationListItem {
                id: sqlx::Row::try_get(row, "id")?,
                listing_id: sqlx::Row::try_get(row, "listing_id")?,
                listing_title: sqlx::Row::try_get(row, "listing_title")?,
                customer_id: sqlx::Row::try_get(row, "customer_id")?,
                owner_id: sqlx::Row::try_get(row, "owner_id")?,
                counterpart_name: sqlx::Row::try_get(row, "counterpart_name")?,
                last_message: sqlx::Row::try_get(row, "last_message")?,
                last_message_at: sqlx::Row::try_get(row, "last_message_at")?,
                created_at: sqlx::Row::try_get(row, "created_at")?,
            })
        })
        .collect::<Result<Vec<_>, ApiError>>()?;
    Ok(Json(ItemsResponse { items }))
}

/// Loads a conversation and ensures the user is a participant.
async fn load_conversation_for_user(
    pool: &SqlitePool,
    id: &str,
    user_id: &str,
) -> Result<ConversationDto, ApiError> {
    let row = sqlx::query(
        "SELECT id, listing_id, customer_id, owner_id, created_at FROM conversations WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| ApiError::not_found("conversation not found"))?;
    let conversation = row_to_conversation(&row)?;
    if conversation.customer_id != user_id && conversation.owner_id != user_id {
        return Err(ApiError::forbidden(
            "not a participant in this conversation",
        ));
    }
    Ok(conversation)
}

async fn list_messages(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
) -> Result<Json<ItemsResponse<MessageDto>>, ApiError> {
    load_conversation_for_user(&state.db, &id, &user.0.id).await?;
    // `rowid` breaks timestamp ties (second precision) in insertion order.
    let rows = sqlx::query(
        "SELECT id, conversation_id, sender_id, body, created_at FROM messages \
         WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC",
    )
    .bind(&id)
    .fetch_all(&state.db)
    .await?;
    let items: Vec<MessageDto> = rows.iter().map(row_to_message).collect::<Result<_, _>>()?;
    Ok(Json(ItemsResponse { items }))
}

#[derive(Debug, Deserialize)]
pub struct SendMessageBody {
    pub body: String,
}

async fn send_message(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<String>,
    payload: Result<Json<SendMessageBody>, JsonRejection>,
) -> Result<(StatusCode, Json<MessageDto>), ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    if body.body.trim().is_empty() {
        return Err(ApiError::validation("message body must not be empty"));
    }
    load_conversation_for_user(&state.db, &id, &user.0.id).await?;
    let message = MessageDto {
        id: Uuid::new_v4().to_string(),
        conversation_id: id,
        sender_id: user.0.id,
        body: body.body,
        created_at: now_rfc3339(),
    };
    sqlx::query(
        "INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&message.id)
    .bind(&message.conversation_id)
    .bind(&message.sender_id)
    .bind(&message.body)
    .bind(&message.created_at)
    .execute(&state.db)
    .await?;
    Ok((StatusCode::CREATED, Json(message)))
}
