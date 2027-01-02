use serde::Deserialize;
use std::time::Duration;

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
            owner: Owner {
                id: "10000000-0000-4000-8000-000000000002".into(),
                name: "Sharmin Akter".into(),
                verified: true,
            },
            created_at: "2025-01-05T09:00:00Z".into(),
        },
    ]
}
