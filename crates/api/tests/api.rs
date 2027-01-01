//! Integration tests for the Kuthuri API, exercised in-process via
//! `tower::ServiceExt::oneshot` against a fresh temp-file SQLite database
//! (migrations + seed run at startup, dev OTP enabled).

use axum::{
    body::Body,
    http::{Request, StatusCode},
    Router,
};
use http_body_util::BodyExt;
use kuthuri_api::{
    build_app,
    config::Config,
    seed::{SEED_ADMIN_ID, SEED_CUSTOMER_ID, SEED_HOMEOWNER_ID},
    state::AppState,
};
use kuthuri_core::haversine_km;
use serde_json::{json, Value};
use tower::ServiceExt;
use uuid::Uuid;

/// Test application bound to a throwaway SQLite file.
struct TestApp {
    app: Router,
    db_path: std::path::PathBuf,
}

impl TestApp {
    async fn new() -> Self {
        let db_path = std::env::temp_dir().join(format!("kuthuri-test-{}.db", Uuid::new_v4()));
        let config = Config {
            port: 8080,
            database_url: format!("sqlite://{}?mode=rwc", db_path.display()),
            jwt_secret: "test-secret".to_string(),
            dev_otp: true,
            cors_origins: vec![],
        };
        let state = AppState::connect(config).await.expect("connect test app");
        Self {
            app: build_app(state),
            db_path,
        }
    }

    async fn call(
        &self,
        method: &str,
        uri: &str,
        body: Option<Value>,
        token: Option<&str>,
    ) -> (StatusCode, Value) {
        let mut builder = Request::builder().method(method).uri(uri);
        if body.is_some() {
            builder = builder.header("content-type", "application/json");
        }
        if let Some(token) = token {
            builder = builder.header("authorization", format!("Bearer {token}"));
        }
        let payload = body
            .map(|b| Body::from(serde_json::to_vec(&b).unwrap()))
            .unwrap_or_else(Body::empty);
        let response = self
            .app
            .clone()
            .oneshot(builder.body(payload).unwrap())
            .await
            .unwrap();
        let status = response.status();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let json = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes).unwrap()
        };
        (status, json)
    }

    /// Requests an OTP for `phone` and verifies it with the dev code,
    /// returning the access token.
    async fn login(&self, phone: &str, role: Option<&str>) -> String {
        let (status, body) = self
            .call(
                "POST",
                "/api/v1/auth/otp/request",
                Some(json!({"phone": phone})),
                None,
            )
            .await;
        assert_eq!(status, StatusCode::OK, "otp request failed: {body}");
        let dev_code = body["dev_code"].as_str().expect("dev_code present");
        let mut verify = json!({"phone": phone, "code": dev_code});
        if let Some(role) = role {
            verify["role"] = json!(role);
        }
        let (status, body) = self
            .call("POST", "/api/v1/auth/otp/verify", Some(verify), None)
            .await;
        assert_eq!(status, StatusCode::OK, "otp verify failed: {body}");
        body["access_token"].as_str().unwrap().to_string()
    }
}

impl Drop for TestApp {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.db_path);
        let _ = std::fs::remove_file(format!("{}-wal", self.db_path.display()));
        let _ = std::fs::remove_file(format!("{}-shm", self.db_path.display()));
    }
}

fn error_code(body: &Value) -> &str {
    body["error"]["code"].as_str().expect("error code present")
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

#[tokio::test]
async fn health_endpoints() {
    let app = TestApp::new().await;
    for uri in ["/health", "/api/v1/health"] {
        let (status, body) = app.call("GET", uri, None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["status"], "ok");
        assert_eq!(body["version"], "0.1.0");
    }
}

// ---------------------------------------------------------------------------
// Auth: OTP flow, /me, validation, unauthorized
// ---------------------------------------------------------------------------

#[tokio::test]
async fn otp_flow_and_me() {
    let app = TestApp::new().await;
    let phone = "+8801812345678";

    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/request",
            Some(json!({"phone": phone})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["sent"], true);
    let dev_code = body["dev_code"].as_str().unwrap().to_string();
    assert_eq!(dev_code.len(), 6);

    // Wrong code -> 400 invalid_otp.
    let wrong_code = if dev_code == "000000" {
        "000001"
    } else {
        "000000"
    };
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/verify",
            Some(json!({"phone": phone, "code": wrong_code})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "invalid_otp");

    // Correct code -> tokens + user.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/verify",
            Some(json!({
                "phone": phone,
                "code": dev_code,
                "name": "Test User",
                "role": "homeowner"
            })),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK, "verify failed: {body}");
    let access_token = body["access_token"].as_str().unwrap().to_string();
    assert!(body["refresh_token"].as_str().is_some());
    assert_eq!(body["user"]["phone"], phone);
    assert_eq!(body["user"]["name"], "Test User");
    assert_eq!(body["user"]["verified"], true);
    assert!(body["user"]["roles"]
        .as_array()
        .unwrap()
        .iter()
        .any(|r| r == "homeowner"));

    // /me with the access token.
    let (status, body) = app
        .call("GET", "/api/v1/me", None, Some(&access_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["phone"], phone);

    // /me without a token -> 401.
    let (status, body) = app.call("GET", "/api/v1/me", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(error_code(&body), "unauthorized");
}

#[tokio::test]
async fn invalid_phone_is_rejected() {
    let app = TestApp::new().await;
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/request",
            Some(json!({"phone": "12345"})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "validation_error");
}

#[tokio::test]
async fn otp_rate_limit() {
    let app = TestApp::new().await;
    let phone = "+8801912345678";
    for i in 0..5 {
        let (status, _) = app
            .call(
                "POST",
                "/api/v1/auth/otp/request",
                Some(json!({"phone": phone})),
                None,
            )
            .await;
        assert_eq!(status, StatusCode::OK, "request {i} should succeed");
    }
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/request",
            Some(json!({"phone": phone})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(error_code(&body), "rate_limited");
}

#[tokio::test]
async fn admin_role_cannot_be_requested() {
    let app = TestApp::new().await;
    let phone = "+8801612345678";
    let (_, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/request",
            Some(json!({"phone": phone})),
            None,
        )
        .await;
    let dev_code = body["dev_code"].as_str().unwrap();
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/verify",
            Some(json!({"phone": phone, "code": dev_code, "role": "admin"})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "validation_error");
}

// ---------------------------------------------------------------------------
// Refresh token rotation
// ---------------------------------------------------------------------------

#[tokio::test]
async fn refresh_rotation_rejects_reuse() {
    let app = TestApp::new().await;
    let phone = "+8801512345678";
    let (_, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/request",
            Some(json!({"phone": phone})),
            None,
        )
        .await;
    let dev_code = body["dev_code"].as_str().unwrap();
    let (_, body) = app
        .call(
            "POST",
            "/api/v1/auth/otp/verify",
            Some(json!({"phone": phone, "code": dev_code})),
            None,
        )
        .await;
    let refresh_token = body["refresh_token"].as_str().unwrap().to_string();

    // First rotation succeeds and issues a new pair.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/refresh",
            Some(json!({"refresh_token": refresh_token})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK, "refresh failed: {body}");
    assert!(body["access_token"].as_str().is_some());
    let new_refresh = body["refresh_token"].as_str().unwrap().to_string();
    assert_ne!(new_refresh, refresh_token);

    // Reusing the revoked token -> 401.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/auth/refresh",
            Some(json!({"refresh_token": refresh_token})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(error_code(&body), "unauthorized");

    // The new token works.
    let (status, _) = app
        .call(
            "POST",
            "/api/v1/auth/refresh",
            Some(json!({"refresh_token": new_refresh})),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
}

// ---------------------------------------------------------------------------
// RBAC + listing lifecycle
// ---------------------------------------------------------------------------

fn listing_payload(title: &str) -> Value {
    json!({
        "title": title,
        "kind": "rent",
        "property_type": "apartment",
        "price_bdt": 30000,
        "area": "Dhanmondi",
        "beds": 2,
        "baths": 2,
        "size_sqft": 900,
        "description": "A test listing created by the integration suite.",
        "amenities": ["lift", "generator"],
        "images": ["https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200&q=80"],
        "lat": 23.7461,
        "lng": 90.3742
    })
}

#[tokio::test]
async fn rbac_and_listing_lifecycle() {
    let app = TestApp::new().await;
    let customer_token = app.login("+8801700000001", None).await; // seeded customer
    let owner_token = app.login("+8801700000002", None).await; // seeded homeowner
    let admin_token = app.login("+8801700000003", None).await; // seeded admin

    // Customer cannot create listings.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/listings",
            Some(listing_payload("Customer listing attempt")),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(error_code(&body), "forbidden");

    // Homeowner creates a listing -> pending.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/listings",
            Some(listing_payload("Integration test apartment in Dhanmondi")),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED, "create failed: {body}");
    assert_eq!(body["status"], "pending");
    let listing_id = body["id"].as_str().unwrap().to_string();
    assert_eq!(body["owner"]["id"], SEED_HOMEOWNER_ID);

    // Pending listing is not in public search, but visible to its owner.
    let (status, body) = app
        .call(
            "GET",
            "/api/v1/listings?q=Integration%20test%20apartment",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 0);

    let (status, _) = app
        .call("GET", &format!("/api/v1/listings/{listing_id}"), None, None)
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _) = app
        .call(
            "GET",
            &format!("/api/v1/listings/{listing_id}"),
            None,
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);

    // It shows up in the owner's own listings.
    let (status, body) = app
        .call("GET", "/api/v1/me/listings", None, Some(&owner_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"]
        .as_array()
        .unwrap()
        .iter()
        .any(|l| l["id"] == listing_id));

    // Customer cannot list their "listings" either.
    let (status, _) = app
        .call("GET", "/api/v1/me/listings", None, Some(&customer_token))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Admin approves -> published and publicly searchable.
    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/admin/listings/{listing_id}/approve"),
            None,
            Some(&admin_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK, "approve failed: {body}");
    assert_eq!(body["status"], "published");

    // Approving again is an invalid transition -> 409.
    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/admin/listings/{listing_id}/approve"),
            None,
            Some(&admin_token),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(error_code(&body), "conflict");

    let (status, body) = app
        .call(
            "GET",
            "/api/v1/listings?q=Integration%20test%20apartment",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 1);
    assert_eq!(body["items"][0]["id"], listing_id);

    // Non-admin cannot use admin endpoints.
    let (status, _) = app
        .call("GET", "/api/v1/admin/stats", None, Some(&owner_token))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Owner can archive their own published listing.
    let (status, body) = app
        .call(
            "PATCH",
            &format!("/api/v1/listings/{listing_id}"),
            Some(json!({"status": "archived"})),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK, "archive failed: {body}");
    assert_eq!(body["status"], "archived");

    // Owner cannot approve (pending -> published) their own listing.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/listings",
            Some(listing_payload("Another owner listing for transition test")),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let second_id = body["id"].as_str().unwrap().to_string();
    let (status, body) = app
        .call(
            "PATCH",
            &format!("/api/v1/listings/{second_id}"),
            Some(json!({"status": "published"})),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(error_code(&body), "conflict");

    // Non-owner PATCH -> 403; DELETE works for the owner.
    let (status, _) = app
        .call(
            "PATCH",
            &format!("/api/v1/listings/{second_id}"),
            Some(json!({"title": "Hijacked title"})),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = app
        .call(
            "DELETE",
            &format!("/api/v1/listings/{second_id}"),
            None,
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["deleted"], true);

    let (status, _) = app
        .call("GET", &format!("/api/v1/listings/{second_id}"), None, None)
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

// ---------------------------------------------------------------------------
// Search filters
// ---------------------------------------------------------------------------

#[tokio::test]
async fn search_filters() {
    let app = TestApp::new().await;

    // kind=rent: every item is a rent listing.
    let (status, body) = app
        .call("GET", "/api/v1/listings?kind=rent", None, None)
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert!(!items.is_empty());
    assert!(items.iter().all(|l| l["kind"] == "rent"));
    assert_eq!(body["total"], items.len() as u64);

    // area contains (case-insensitive).
    let (status, body) = app
        .call("GET", "/api/v1/listings?area=dhanmondi", None, None)
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 2);
    assert!(items.iter().all(|l| l["area"]
        .as_str()
        .unwrap()
        .to_lowercase()
        .contains("dhanmondi")));

    // Price range.
    let (status, body) = app
        .call(
            "GET",
            "/api/v1/listings?min_price=40000&max_price=60000",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert!(!items.is_empty());
    assert!(items
        .iter()
        .all(|l| l["price_bdt"].as_i64().unwrap() >= 40000
            && l["price_bdt"].as_i64().unwrap() <= 60000));

    // beds is a minimum.
    let (status, body) = app.call("GET", "/api/v1/listings?beds=4", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"]
        .as_array()
        .unwrap()
        .iter()
        .all(|l| l["beds"].as_i64().unwrap() >= 4));

    // q matches title/area/description case-insensitively.
    let (status, body) = app
        .call("GET", "/api/v1/listings?q=bashundhara", None, None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["total"].as_u64().unwrap() >= 1);

    // property_type filter.
    let (status, body) = app
        .call("GET", "/api/v1/listings?property_type=studio", None, None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"]
        .as_array()
        .unwrap()
        .iter()
        .all(|l| l["property_type"] == "studio"));

    // Geo radius around Dhanmondi: everything returned is within the radius.
    let (status, body) = app
        .call(
            "GET",
            "/api/v1/listings?lat=23.7461&lng=90.3742&radius_km=6",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK, "geo search failed: {body}");
    let items = body["items"].as_array().unwrap();
    assert!(!items.is_empty());
    for item in items {
        let d = haversine_km(
            23.7461,
            90.3742,
            item["lat"].as_f64().unwrap(),
            item["lng"].as_f64().unwrap(),
        );
        assert!(d <= 6.0, "listing {} is {d}km away", item["id"]);
    }

    // Pagination metadata.
    let (status, body) = app
        .call("GET", "/api/v1/listings?per_page=3&page=2", None, None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["page"], 2);
    assert_eq!(body["per_page"], 3);
    assert_eq!(body["items"].as_array().unwrap().len(), 3);
    assert!(body["total"].as_u64().unwrap() > 3);

    // Invalid params -> 400.
    let (status, body) = app
        .call("GET", "/api/v1/listings?kind=lease", None, None)
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "validation_error");

    let (status, _) = app
        .call(
            "GET",
            "/api/v1/listings?min_price=100&max_price=50",
            None,
            None,
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = app
        .call("GET", "/api/v1/listings?lat=23.7", None, None)
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

// ---------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------

#[tokio::test]
async fn favorites_flow() {
    let app = TestApp::new().await;
    let token = app.login("+8801700000001", None).await;

    // Pick a published seeded listing.
    let (_, body) = app
        .call("GET", "/api/v1/listings?per_page=1", None, None)
        .await;
    let listing_id = body["items"][0]["id"].as_str().unwrap().to_string();

    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/favorites/{listing_id}"),
            None,
            Some(&token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["favorited"], true);

    // Idempotent re-add.
    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/favorites/{listing_id}"),
            None,
            Some(&token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["favorited"], true);

    let (status, body) = app
        .call("GET", "/api/v1/favorites", None, Some(&token))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().unwrap().len(), 1);
    assert_eq!(body["items"][0]["id"], listing_id);

    let (status, body) = app
        .call(
            "DELETE",
            &format!("/api/v1/favorites/{listing_id}"),
            None,
            Some(&token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["favorited"], false);

    let (_, body) = app
        .call("GET", "/api/v1/favorites", None, Some(&token))
        .await;
    assert_eq!(body["items"].as_array().unwrap().len(), 0);

    // Favorites require auth.
    let (status, _) = app.call("GET", "/api/v1/favorites", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

// ---------------------------------------------------------------------------
// Viewings
// ---------------------------------------------------------------------------

#[tokio::test]
async fn viewing_flow_both_sides() {
    let app = TestApp::new().await;
    let customer_token = app.login("+8801700000001", None).await;
    let owner_token = app.login("+8801700000002", None).await;

    // Find a published listing owned by the seeded homeowner (Sharmin).
    let (_, body) = app
        .call("GET", "/api/v1/me/listings", None, Some(&owner_token))
        .await;
    let listing = body["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|l| l["status"] == "published")
        .expect("homeowner has a published listing");
    let listing_id = listing["id"].as_str().unwrap().to_string();
    let listing_title = listing["title"].as_str().unwrap().to_string();

    // Invalid preferred_at -> 400.
    let (status, _) = app
        .call(
            "POST",
            &format!("/api/v1/listings/{listing_id}/viewings"),
            Some(json!({"preferred_at": "not-a-date"})),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Create a viewing.
    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/listings/{listing_id}/viewings"),
            Some(json!({
                "preferred_at": "2025-06-01T10:00:00Z",
                "message": "Can I visit on Saturday?"
            })),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED, "viewing failed: {body}");
    assert_eq!(body["status"], "requested");
    assert_eq!(body["listing_id"], listing_id);
    assert_eq!(body["customer_id"], SEED_CUSTOMER_ID);

    // Customer side.
    let (status, body) = app
        .call("GET", "/api/v1/viewings", None, Some(&customer_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["role_in_viewing"], "customer");
    assert_eq!(items[0]["listing_title"], listing_title);
    assert_eq!(items[0]["counterpart_name"], "Sharmin Akter");

    // Owner side (incoming).
    let (status, body) = app
        .call("GET", "/api/v1/viewings", None, Some(&owner_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["role_in_viewing"], "owner");
    assert_eq!(items[0]["counterpart_name"], "Arif Rahman");
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

#[tokio::test]
async fn conversation_flow() {
    let app = TestApp::new().await;
    let customer_token = app.login("+8801700000001", None).await;
    let owner_token = app.login("+8801700000002", None).await;

    // Pick a published listing owned by the seeded homeowner.
    let (_, body) = app
        .call("GET", "/api/v1/me/listings", None, Some(&owner_token))
        .await;
    let listing = body["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|l| l["status"] == "published")
        .expect("homeowner has a published listing");
    let listing_id = listing["id"].as_str().unwrap().to_string();

    // Cannot message your own listing.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/conversations",
            Some(json!({"listing_id": listing_id, "message": "hello"})),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error_code(&body), "validation_error");

    // Start a conversation.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/conversations",
            Some(json!({"listing_id": listing_id, "message": "Is this still available?"})),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED, "conversation failed: {body}");
    let conversation_id = body["id"].as_str().unwrap().to_string();
    assert_eq!(body["customer_id"], SEED_CUSTOMER_ID);
    assert_eq!(body["owner_id"], SEED_HOMEOWNER_ID);

    // Starting again reuses the conversation (200) and appends a message.
    let (status, body) = app
        .call(
            "POST",
            "/api/v1/conversations",
            Some(json!({"listing_id": listing_id, "message": "One more question"})),
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], conversation_id);

    // Owner replies.
    let (status, _) = app
        .call(
            "POST",
            &format!("/api/v1/conversations/{conversation_id}/messages"),
            Some(json!({"body": "Yes, it is available."})),
            Some(&owner_token),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);

    // Messages, oldest first.
    let (status, body) = app
        .call(
            "GET",
            &format!("/api/v1/conversations/{conversation_id}/messages"),
            None,
            Some(&customer_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 3);
    assert_eq!(items[0]["body"], "Is this still available?");
    assert_eq!(items[2]["body"], "Yes, it is available.");

    // Non-participant cannot read the messages.
    let other_token = app.login("+8801700000004", None).await;
    let (status, _) = app
        .call(
            "GET",
            &format!("/api/v1/conversations/{conversation_id}/messages"),
            None,
            Some(&other_token),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Conversation list shows the last message and counterpart.
    let (status, body) = app
        .call("GET", "/api/v1/conversations", None, Some(&customer_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["id"], conversation_id);
    assert_eq!(items[0]["last_message"], "Yes, it is available.");
    assert_eq!(items[0]["counterpart_name"], "Sharmin Akter");
    assert!(items[0]["last_message_at"].is_string());

    // Owner sees the same conversation from their side.
    let (_, body) = app
        .call("GET", "/api/v1/conversations", None, Some(&owner_token))
        .await;
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["counterpart_name"], "Arif Rahman");
}

// ---------------------------------------------------------------------------
// Admin endpoints
// ---------------------------------------------------------------------------

#[tokio::test]
async fn admin_endpoints() {
    let app = TestApp::new().await;
    let admin_token = app.login("+8801700000003", None).await;

    let (status, body) = app
        .call("GET", "/api/v1/admin/stats", None, Some(&admin_token))
        .await;
    assert_eq!(status, StatusCode::OK, "stats failed: {body}");
    assert!(body["users"].as_i64().unwrap() >= 4);
    assert!(body["listings_total"].as_i64().unwrap() >= 12);
    assert_eq!(body["listings_pending"].as_i64().unwrap(), 2);
    assert!(body["listings_published"].as_i64().unwrap() >= 10);

    // All listings, and filtered by status.
    let (status, body) = app
        .call("GET", "/api/v1/admin/listings", None, Some(&admin_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"].as_array().unwrap().len() >= 12);

    let (status, body) = app
        .call(
            "GET",
            "/api/v1/admin/listings?status=pending",
            None,
            Some(&admin_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().unwrap().len(), 2);
    assert!(body["items"]
        .as_array()
        .unwrap()
        .iter()
        .all(|l| l["status"] == "pending"));

    // Invalid status value -> 400.
    let (status, _) = app
        .call(
            "GET",
            "/api/v1/admin/listings?status=bogus",
            None,
            Some(&admin_token),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Reject one of the pending listings.
    let pending_id = body["items"][0]["id"].as_str().unwrap().to_string();
    let (status, body) = app
        .call(
            "POST",
            &format!("/api/v1/admin/listings/{pending_id}/reject"),
            None,
            Some(&admin_token),
        )
        .await;
    assert_eq!(status, StatusCode::OK, "reject failed: {body}");
    assert_eq!(body["status"], "rejected");

    // Users list.
    let (status, body) = app
        .call("GET", "/api/v1/admin/users", None, Some(&admin_token))
        .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert!(items.len() >= 4);
    assert!(items.iter().any(|u| u["id"] == SEED_ADMIN_ID));
    assert!(items
        .iter()
        .any(|u| u["roles"].as_array().unwrap().iter().any(|r| r == "admin")));
}
