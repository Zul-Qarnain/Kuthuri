use axum::{
    extract::{rejection::JsonRejection, FromRequestParts, State},
    http::{header, HeaderMap},
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    error::ApiError,
    models::{load_user, load_user_by_phone, UserDto},
    state::AppState,
    util::{now_rfc3339, rfc3339, sha256_hex},
};
use kuthuri_core::{normalize_phone, Role};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/otp/request", post(otp_request))
        .route("/auth/otp/verify", post(otp_verify))
        .route("/auth/refresh", post(refresh))
        .route("/me", get(me))
}

const OTP_TTL_MINUTES: i64 = 5;
const OTP_MAX_ATTEMPTS: i64 = 5;
const OTP_REQUEST_WINDOW_MINUTES: i64 = 15;
const OTP_REQUEST_MAX: i64 = 5;
const ACCESS_TOKEN_TTL_SECONDS: i64 = 3600;
const REFRESH_TOKEN_TTL_DAYS: i64 = 30;

// ---------------------------------------------------------------------------
// JWT
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub roles: Vec<String>,
    pub iat: usize,
    pub exp: usize,
}

pub fn issue_access_token(user: &UserDto, secret: &str) -> Result<String, ApiError> {
    let now = Utc::now().timestamp() as usize;
    let claims = Claims {
        sub: user.id.clone(),
        roles: user.roles.iter().map(|r| r.as_str().to_string()).collect(),
        iat: now,
        exp: now + ACCESS_TOKEN_TTL_SECONDS as usize,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| ApiError::internal("sign access token", e))
}

fn decode_access_token(token: &str, secret: &str) -> Result<Claims, ApiError> {
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::new(Algorithm::HS256),
    )
    .map(|data| data.claims)
    .map_err(|_| ApiError::unauthorized("invalid or expired access token"))
}

// ---------------------------------------------------------------------------
// Extractors
// ---------------------------------------------------------------------------

/// Authenticated user, resolved from the Bearer JWT and loaded fresh from the
/// database (so role changes apply immediately).
pub struct AuthUser(pub UserDto);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut axum::http::request::Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        authenticate(&parts.headers, state).await.map(AuthUser)
    }
}

pub async fn authenticate(headers: &HeaderMap, state: &AppState) -> Result<UserDto, ApiError> {
    let token =
        bearer_token(headers).ok_or_else(|| ApiError::unauthorized("missing bearer token"))?;
    let claims = decode_access_token(token, &state.config.jwt_secret)?;
    load_user(&state.db, &claims.sub)
        .await?
        .ok_or_else(|| ApiError::unauthorized("user not found"))
}

/// Best-effort authentication: anonymous when the header is missing or the
/// token is invalid. Used by endpoints with public-and-private variants.
pub async fn authenticate_optional(headers: &HeaderMap, state: &AppState) -> Option<UserDto> {
    authenticate(headers, state).await.ok()
}

fn bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

// ---------------------------------------------------------------------------
// OTP request
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct OtpRequestBody {
    pub phone: String,
}

#[derive(Debug, Serialize)]
pub struct OtpRequestResponse {
    pub sent: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dev_code: Option<String>,
}

async fn otp_request(
    State(state): State<AppState>,
    payload: Result<Json<OtpRequestBody>, JsonRejection>,
) -> Result<Json<OtpRequestResponse>, ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let phone = normalize_phone(&body.phone).map_err(|e| ApiError::validation(e.to_string()))?;

    // Rate limit: max 5 OTP requests per phone per 15 minutes.
    let since = rfc3339(Utc::now() - Duration::minutes(OTP_REQUEST_WINDOW_MINUTES));
    let count: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM otp_codes WHERE phone = ? AND created_at >= ?")
            .bind(&phone)
            .bind(&since)
            .fetch_one(&state.db)
            .await?;
    if count >= OTP_REQUEST_MAX {
        return Err(ApiError::rate_limited(
            "too many OTP requests for this phone; try again later",
        ));
    }

    let code = format!("{:06}", rand::thread_rng().gen_range(0..1_000_000u32));
    let salt = hex::encode(rand::thread_rng().gen::<[u8; 16]>());
    let code_hash = hash_code(&salt, &code);
    let now = now_rfc3339();
    let expires_at = rfc3339(Utc::now() + Duration::minutes(OTP_TTL_MINUTES));
    sqlx::query(
        "INSERT INTO otp_codes (id, phone, code_hash, salt, expires_at, attempts, created_at, consumed_at) \
         VALUES (?, ?, ?, ?, ?, 0, ?, NULL)",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(&phone)
    .bind(code_hash)
    .bind(salt)
    .bind(expires_at)
    .bind(&now)
    .execute(&state.db)
    .await?;

    let dev_code = state.config.dev_otp.then_some(code);
    Ok(Json(OtpRequestResponse {
        sent: true,
        dev_code,
    }))
}

/// sha256(salt + code), hex encoded. Only the hash and salt are stored.
fn hash_code(salt: &str, code: &str) -> String {
    sha256_hex(&format!("{salt}{code}"))
}

// ---------------------------------------------------------------------------
// OTP verify
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct OtpVerifyBody {
    pub phone: String,
    pub code: String,
    pub name: Option<String>,
    pub role: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct OtpVerifyResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub user: UserDto,
}

async fn otp_verify(
    State(state): State<AppState>,
    payload: Result<Json<OtpVerifyBody>, JsonRejection>,
) -> Result<Json<OtpVerifyResponse>, ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let phone = normalize_phone(&body.phone).map_err(|e| ApiError::validation(e.to_string()))?;
    let role = match body.role.as_deref() {
        None | Some("customer") => Role::Customer,
        Some("homeowner") => Role::Homeowner,
        Some("admin") => {
            return Err(ApiError::validation(
                "role 'admin' cannot be requested via OTP",
            ))
        }
        Some(other) => {
            return Err(ApiError::validation(format!("unknown role: {other}")));
        }
    };

    let row = sqlx::query(
        "SELECT id, code_hash, salt, expires_at, attempts FROM otp_codes \
         WHERE phone = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1",
    )
    .bind(&phone)
    .fetch_optional(&state.db)
    .await?;
    let Some(row) = row else {
        return Err(ApiError::invalid_otp("no OTP requested for this phone"));
    };
    let otp_id: String = row.try_get("id")?;
    let code_hash: String = row.try_get("code_hash")?;
    let salt: String = row.try_get("salt")?;
    let expires_at: String = row.try_get("expires_at")?;
    let attempts: i64 = row.try_get("attempts")?;

    if attempts >= OTP_MAX_ATTEMPTS {
        return Err(ApiError::rate_limited(
            "too many failed attempts; request a new code",
        ));
    }
    if now_rfc3339() > expires_at {
        return Err(ApiError::otp_expired("OTP has expired; request a new code"));
    }
    if hash_code(&salt, &body.code) != code_hash {
        let new_attempts = attempts + 1;
        sqlx::query("UPDATE otp_codes SET attempts = ? WHERE id = ?")
            .bind(new_attempts)
            .bind(&otp_id)
            .execute(&state.db)
            .await?;
        if new_attempts >= OTP_MAX_ATTEMPTS {
            return Err(ApiError::rate_limited(
                "too many failed attempts; request a new code",
            ));
        }
        return Err(ApiError::invalid_otp("incorrect OTP code"));
    }
    sqlx::query("UPDATE otp_codes SET consumed_at = ? WHERE id = ?")
        .bind(now_rfc3339())
        .bind(&otp_id)
        .execute(&state.db)
        .await?;

    // Find or create the user. Phone verification always sets verified=true.
    let user = match load_user_by_phone(&state.db, &phone).await? {
        Some(mut user) => {
            // Existing users may pick up the homeowner role; admin is never
            // grantable through this flow.
            if role == Role::Homeowner && !user.roles.contains(&Role::Homeowner) {
                sqlx::query(
                    "INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, 'homeowner')",
                )
                .bind(&user.id)
                .execute(&state.db)
                .await?;
                user.roles.push(Role::Homeowner);
            }
            sqlx::query("UPDATE users SET verified = 1 WHERE id = ?")
                .bind(&user.id)
                .execute(&state.db)
                .await?;
            user.verified = true;
            user
        }
        None => {
            let name = body
                .name
                .filter(|n| !n.trim().is_empty())
                .unwrap_or_else(|| "Kuthuri user".to_string());
            let id = Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO users (id, phone, name, verified, created_at) VALUES (?, ?, ?, 1, ?)",
            )
            .bind(&id)
            .bind(&phone)
            .bind(&name)
            .bind(now_rfc3339())
            .execute(&state.db)
            .await?;
            sqlx::query("INSERT INTO user_roles (user_id, role) VALUES (?, ?)")
                .bind(&id)
                .bind(role.as_str())
                .execute(&state.db)
                .await?;
            UserDto {
                id,
                phone: phone.clone(),
                name,
                roles: vec![role],
                verified: true,
            }
        }
    };

    let access_token = issue_access_token(&user, &state.config.jwt_secret)?;
    let refresh_token = issue_refresh_token(&state.db, &user.id).await?;
    Ok(Json(OtpVerifyResponse {
        access_token,
        refresh_token,
        user,
    }))
}

// ---------------------------------------------------------------------------
// Refresh token rotation
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
pub struct RefreshBody {
    pub refresh_token: String,
}

#[derive(Debug, Serialize)]
pub struct RefreshResponse {
    pub access_token: String,
    pub refresh_token: String,
}

async fn issue_refresh_token(pool: &sqlx::SqlitePool, user_id: &str) -> Result<String, ApiError> {
    let raw = hex::encode(rand::thread_rng().gen::<[u8; 32]>());
    let now = Utc::now();
    sqlx::query(
        "INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, revoked_at, created_at) \
         VALUES (?, ?, ?, ?, NULL, ?)",
    )
    .bind(Uuid::new_v4().to_string())
    .bind(user_id)
    .bind(sha256_hex(&raw))
    .bind(rfc3339(now + Duration::days(REFRESH_TOKEN_TTL_DAYS)))
    .bind(rfc3339(now))
    .execute(pool)
    .await?;
    Ok(raw)
}

async fn refresh(
    State(state): State<AppState>,
    payload: Result<Json<RefreshBody>, JsonRejection>,
) -> Result<Json<RefreshResponse>, ApiError> {
    let Json(body) = payload.map_err(|e| ApiError::validation(e.body_text()))?;
    let row = sqlx::query(
        "SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ?",
    )
    .bind(sha256_hex(&body.refresh_token))
    .fetch_optional(&state.db)
    .await?;
    let Some(row) = row else {
        return Err(ApiError::unauthorized("invalid refresh token"));
    };
    let id: String = row.try_get("id")?;
    let user_id: String = row.try_get("user_id")?;
    let expires_at: String = row.try_get("expires_at")?;
    let revoked_at: Option<String> = row.try_get("revoked_at")?;
    if revoked_at.is_some() {
        // Reuse of a rotated token: reject.
        return Err(ApiError::unauthorized("refresh token already used"));
    }
    if now_rfc3339() > expires_at {
        return Err(ApiError::unauthorized("refresh token expired"));
    }
    // Rotate: revoke the old token, issue a new pair.
    sqlx::query("UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?")
        .bind(now_rfc3339())
        .bind(&id)
        .execute(&state.db)
        .await?;
    let user = load_user(&state.db, &user_id)
        .await?
        .ok_or_else(|| ApiError::unauthorized("user not found"))?;
    let access_token = issue_access_token(&user, &state.config.jwt_secret)?;
    let refresh_token = issue_refresh_token(&state.db, &user.id).await?;
    Ok(Json(RefreshResponse {
        access_token,
        refresh_token,
    }))
}

// ---------------------------------------------------------------------------
// /me
// ---------------------------------------------------------------------------

async fn me(user: AuthUser) -> Json<UserDto> {
    Json(user.0)
}
