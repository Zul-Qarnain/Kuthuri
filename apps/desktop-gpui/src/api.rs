use serde::Deserialize;
use std::time::Duration;

// ---------------------------------------------------------------------------
// Auth types
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct User {
    pub id: String,
    pub phone: String,
    pub name: String,
    pub roles: Vec<String>,
    pub verified: bool,
}

#[derive(Clone, Debug, Deserialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub user: User,
}

#[derive(Clone, Debug, Deserialize)]
pub struct OtpRequest {
    pub phone: String,
}

#[derive(Clone, Debug, Deserialize)]
pub struct OtpVerify {
    pub phone: String,
    pub code: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub role: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct OtpRequestResult {
    pub sent: bool,
    #[serde(default)]
    pub dev_code: Option<String>,
}

// ---------------------------------------------------------------------------
// Listing types
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Owner {
    pub id: String,
    pub name: String,
    pub verified: bool,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Listing {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub property_type: String,
    pub price_bdt: u64,
    pub area: String,
    #[serde(default)]
    pub address: Option<String>,
    pub beds: u32,
    pub baths: u32,
    #[serde(default)]
    pub size_sqft: Option<u64>,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub amenities: Vec<String>,
    #[serde(default)]
    pub images: Vec<String>,
    #[serde(default)]
    pub lat: Option<f64>,
    #[serde(default)]
    pub lng: Option<f64>,
    pub status: String,
    #[serde(default)]
    pub featured: Option<bool>,
    #[serde(default)]
    pub promoted_until: Option<String>,
    pub owner: Owner,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
struct ListingResponse {
    items: Vec<Listing>,
}

pub fn api_base() -> String {
    std::env::var("PUBLIC_API_URL")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "http://127.0.0.1:8080".to_string())
}

pub fn fetch_listings() -> Result<Vec<Listing>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings?per_page=12", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let payload: ListingResponse = response
        .into_json()
        .map_err(|error| format!("Could not decode listings: {error}"))?;
    Ok(payload.items)
}

pub fn fetch_listing(id: &str) -> Result<Listing, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings/{id}", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode listing: {error}"))
}

// ---------------------------------------------------------------------------
// Auth functions
// ---------------------------------------------------------------------------

pub fn request_otp(phone: &str) -> Result<OtpRequestResult, String> {
    let base = api_base();
    let url = format!("{}/api/v1/auth/otp/request", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .send_json(serde_json::json!({ "phone": phone }))
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode OTP request: {error}"))
}

pub fn verify_otp(phone: &str, code: &str, name: Option<&str>, role: Option<&str>) -> Result<AuthResponse, String> {
    let base = api_base();
    let url = format!("{}/api/v1/auth/otp/verify", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let mut payload = serde_json::json!({ "phone": phone, "code": code });
    if let Some(n) = name {
        payload["name"] = serde_json::Value::String(n.to_string());
    }
    if let Some(r) = role {
        payload["role"] = serde_json::Value::String(r.to_string());
    }
    let response = agent
        .post(&url)
        .send_json(payload)
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode OTP verify: {error}"))
}

pub fn get_me(access_token: &str) -> Result<User, String> {
    let base = api_base();
    let url = format!("{}/api/v1/me", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode me: {error}"))
}

pub fn refresh_token(_refresh_token: &str) -> Result<AuthResponse, String> {
    let base = api_base();
    let url = format!("{}/api/v1/auth/refresh", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .send_json(serde_json::json!({}))
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode refresh: {error}"))
}

// ---------------------------------------------------------------------------
// Favorites functions
// ---------------------------------------------------------------------------

pub fn get_favorites(access_token: &str) -> Result<Vec<Listing>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/favorites", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let items: Vec<Listing> = response
        .into_json()
        .map_err(|error| format!("Could not decode favorites: {error}"))?;
    Ok(items)
}

pub fn add_favorite(access_token: &str, listing_id: &str) -> Result<(), String> {
    let base = api_base();
    let url = format!("{}/api/v1/favorites", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(serde_json::json!({ "listing_id": listing_id }))
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    Ok(())
}

pub fn remove_favorite(access_token: &str, listing_id: &str) -> Result<(), String> {
    let base = api_base();
    let url = format!("{}/api/v1/favorites/{listing_id}", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    agent
        .delete(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("DELETE {url} failed: {error}"))?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Notifications functions
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Notification {
    pub id: String,
    pub user_id: String,
    pub type_field: String,
    pub title: String,
    pub body: String,
    #[serde(default)]
    pub link: Option<String>,
    #[serde(default)]
    pub read_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
struct NotificationResponse {
    items: Vec<Notification>,
    unread_count: i32,
}

pub fn get_notifications(access_token: &str) -> Result<NotificationResponse, String> {
    let base = api_base();
    let url = format!("{}/api/v1/notifications", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode notifications: {error}"))
}

pub fn mark_notification_read(access_token: &str, notification_id: &str) -> Result<Notification, String> {
    let base = api_base();
    let url = format!("{}/api/v1/notifications/{notification_id}/read", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode notification read: {error}"))
}

pub fn mark_all_notifications_read(access_token: &str) -> Result<(i32, i32), String> {
    let base = api_base();
    let url = format!("{}/api/v1/notifications/read-all", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    let payload: serde_json::Value = response
        .into_json()
        .map_err(|error| format!("Could not decode notifications read-all: {error}"))?;
    let updated = payload["updated"].as_i64().unwrap_or(0) as i32;
    let unread_count = payload["unread_count"].as_i64().unwrap_or(0) as i32;
    Ok((updated, unread_count))
}

// ---------------------------------------------------------------------------
// Conversations & messages functions
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Conversation {
    pub id: String,
    pub listing_id: String,
    #[serde(default)]
    pub listing_title: Option<String>,
    #[serde(default)]
    pub owner_name: Option<String>,
    #[serde(default)]
    pub last_message: Option<String>,
    #[serde(default)]
    pub updated_at: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub body: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
struct ConversationResponse {
    items: Vec<Conversation>,
}

pub fn get_conversations(access_token: &str) -> Result<Vec<Conversation>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/conversations", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let items: Vec<Conversation> = response
        .into_json()
        .map_err(|error| format!("Could not decode conversations: {error}"))?;
    Ok(items)
}

pub fn start_conversation(access_token: &str, listing_id: &str, message: Option<&str>) -> Result<Conversation, String> {
    let base = api_base();
    let url = format!("{}/api/v1/conversations", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let mut payload = serde_json::json!({ "listing_id": listing_id });
    if let Some(m) = message {
        payload["message"] = serde_json::Value::String(m.to_string());
    }
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(payload)
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode conversation: {error}"))
}

pub fn get_messages(access_token: &str, conversation_id: &str) -> Result<Vec<Message>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/conversations/{conversation_id}/messages", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let items: Vec<Message> = response
        .into_json()
        .map_err(|error| format!("Could not decode messages: {error}"))?;
    Ok(items)
}

pub fn send_message(access_token: &str, conversation_id: &str, body: &str) -> Result<Message, String> {
    let base = api_base();
    let url = format!("{}/api/v1/conversations/{conversation_id}/messages", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(serde_json::json!({ "body": body }))
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode message: {error}"))
}

// ---------------------------------------------------------------------------
// Payments functions
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Payment {
    pub id: String,
    pub user_id: String,
    pub listing_id: String,
    pub purpose: String,
    pub amount_bdt: u64,
    pub currency: String,
    pub status: String,
    pub tran_id: String,
    #[serde(default)]
    pub gateway_session_id: Option<String>,
    #[serde(default)]
    pub gateway_transaction_id: Option<String>,
    pub idempotency_key: String,
    #[serde(default)]
    pub metadata: std::collections::HashMap<String, serde_json::Value>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub paid_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PaymentResponse {
    items: Vec<Payment>,
}

pub fn get_payments(access_token: &str) -> Result<Vec<Payment>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/payments", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let items: Vec<Payment> = response
        .into_json()
        .map_err(|error| format!("Could not decode payments: {error}"))?;
    Ok(items)
}

pub fn create_promotion_payment(access_token: &str, listing_id: &str, amount_bdt: u64, idempotency_key: Option<&str>) -> Result<(Payment, String), String> {
    let base = api_base();
    let url = format!("{}/api/v1/payments/promotions", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let mut payload = serde_json::json!({
        "listing_id": listing_id,
        "amount_bdt": amount_bdt
    });
    if let Some(key) = idempotency_key {
        payload["idempotency_key"] = serde_json::Value::String(key.to_string());
    }
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(payload)
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    let payload_value: serde_json::Value = response
        .into_json()
        .map_err(|error| format!("Could not decode promotion payment: {error}"))?;
    let payment: Payment = serde_json::from_value(payload_value["payment"].clone())
        .map_err(|error| format!("Could not decode payment: {error}"))?;
    let redirect_url = payload_value["redirect_url"].as_str()
        .ok_or("redirect_url not found")?
        .to_string();
    Ok((payment, redirect_url))
}

// ---------------------------------------------------------------------------
// Reviews functions
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Review {
    pub id: String,
    pub listing_id: String,
    pub customer_id: String,
    pub rating: u32,
    pub comment: String,
    #[serde(default)]
    pub response: Option<String>,
    #[serde(default)]
    pub response_at: Option<String>,
    #[serde(default)]
    pub hidden: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
struct ReviewList {
    items: Vec<Review>,
    #[serde(default)]
    pub total: i32,
    #[serde(default)]
    pub average_rating: f64,
}

pub fn get_reviews(listing_id: &str) -> Result<ReviewList, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings/{listing_id}/reviews", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode reviews: {error}"))
}

pub fn create_review(access_token: &str, listing_id: &str, rating: u32, comment: &str) -> Result<Review, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings/{listing_id}/reviews", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(serde_json::json!({
            "rating": rating,
            "comment": comment
        }))
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode review: {error}"))
}

// ---------------------------------------------------------------------------
// Offers functions
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Deserialize)]
pub struct Offer {
    pub id: String,
    pub listing_id: String,
    pub customer_id: String,
    pub amount_bdt: u64,
    #[serde(default)]
    pub message: Option<String>,
    pub status: String,
    #[serde(default)]
    pub counter_amount_bdt: Option<u64>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub decided_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OfferResponse {
    items: Vec<Offer>,
}

pub fn get_offers(access_token: &str, listing_id: &str) -> Result<Vec<Offer>, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings/{listing_id}/offers", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let response = agent
        .get(&url)
        .set("Authorization", access_token)
        .call()
        .map_err(|error| format!("GET {url} failed: {error}"))?;
    let items: Vec<Offer> = response
        .into_json()
        .map_err(|error| format!("Could not decode offers: {error}"))?;
    Ok(items)
}

pub fn create_offer(access_token: &str, listing_id: &str, amount_bdt: u64, message: Option<&str>) -> Result<Offer, String> {
    let base = api_base();
    let url = format!("{}/api/v1/listings/{listing_id}/offers", base.trim_end_matches('/'));
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(2))
        .build();
    let mut payload = serde_json::json!({
        "amount_bdt": amount_bdt
    });
    if let Some(m) = message {
        payload["message"] = serde_json::Value::String(m.to_string());
    }
    let response = agent
        .post(&url)
        .set("Authorization", access_token)
        .send_json(payload)
        .map_err(|error| format!("POST {url} failed: {error}"))?;
    response
        .into_json()
        .map_err(|error| format!("Could not decode offer: {error}"))
}

// ---------------------------------------------------------------------------
// Demo data
// ---------------------------------------------------------------------------

pub fn demo_listings() -> Vec<Listing> {
    vec![
        Listing {
            id: "20000000-0000-4000-8000-000000000001".into(),
            title: "Spacious 2-bedroom apartment in Dhanmondi".into(),
            kind: "rent".into(),
            property_type: "apartment".into(),
            price_bdt: 45_000,
            area: "Dhanmondi".into(),
            address: Some("Road 5, Dhanmondi R/A".into()),
            beds: 2,
            baths: 2,
            size_sqft: Some(1050),
            description: "Bright, airy flat a short walk from Dhanmondi Lake.".into(),
            amenities: vec!["lift".into(), "parking".into()],
            images: vec![],
            lat: Some(23.7471),
            lng: Some(90.3752),
            status: "published".into(),
            featured: Some(true),
            promoted_until: Some("2025-02-03T09:00:00Z".into()),
            owner: Owner {
                id: "10000000-0000-4000-8000-000000000002".into(),
                name: "Sharmin Akter".into(),
                verified: true,
            },
            created_at: "2025-01-03T09:00:00Z".into(),
        },
        Listing {
            id: "20000000-0000-4000-8000-000000000002".into(),
            title: "Modern duplex for sale near Dhanmondi Lake".into(),
            kind: "sale".into(),
            property_type: "duplex".into(),
            price_bdt: 18_500_000,
            area: "Dhanmondi".into(),
            address: Some("Road 11, Dhanmondi".into()),
            beds: 4,
            baths: 4,
            size_sqft: Some(2400),
            description: "Contemporary duplex with a rooftop terrace.".into(),
            amenities: vec!["lift".into(), "parking".into()],
            images: vec![],
            lat: Some(23.7452),
            lng: Some(90.3731),
            status: "published".into(),
            featured: Some(false),
            promoted_until: None,
            owner: Owner {
                id: "10000000-0000-4000-8000-000000000004".into(),
                name: "Tanvir Hasan".into(),
                verified: true,
            },
            created_at: "2025-01-04T09:00:00Z".into(),
        },
        Listing {
            id: "20000000-0000-4000-8000-000000000003".into(),
            title: "Family flat in Mirpur DOHS area".into(),
            kind: "rent".into(),
            property_type: "apartment".into(),
            price_bdt: 25_000,
            area: "Mirpur".into(),
            address: Some("DOHS Mirror, Mirpur".into()),
            beds: 3,
            baths: 2,
            size_sqft: Some(1200),
            description: "Quiet family flat with covered parking.".into(),
            amenities: vec!["lift".into(), "security".into()],
            images: vec![],
            lat: Some(23.8231),
            lng: Some(90.3662),
            status: "published".into(),
            featured: Some(false),
            promoted_until: None,
            owner: Owner {
                id: "10000000-0000-4000-8000-000000000002".into(),
                name: "Sharmin Akter".into(),
                verified: true,
            },
            created_at: "2025-01-05T09:00:00Z".into(),
        },
    ]
}
