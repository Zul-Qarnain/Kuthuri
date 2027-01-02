use serde::Deserialize;

#[derive(Clone, Debug, Deserialize)]
pub struct Listing {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub property_type: String,
    pub price_bdt: u64,
    pub area: String,
    pub beds: u32,
    pub baths: u32,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub status: String,
    pub images: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct ListingsResponse {
    items: Vec<Listing>,
}

pub fn api_base() -> String {
    std::env::var("PUBLIC_API_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "http://127.0.0.1:8080".to_string())
}

pub fn fetch_listings() -> Vec<Listing> {
    let _base = api_base();
    
    // Fallback to demo data
    demo_listings()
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
            beds: 2,
            baths: 2,
            lat: Some(23.7471),
            lng: Some(90.3752),
            status: "published".into(),
            images: vec![],
        },
        Listing {
            id: "20000000-0000-4000-8000-000000000002".into(),
            title: "Modern duplex for sale near Dhanmondi Lake".into(),
            kind: "sale".into(),
            property_type: "duplex".into(),
            price_bdt: 18_500_000,
            area: "Dhanmondi".into(),
            beds: 4,
            baths: 4,
            lat: Some(23.7452),
            lng: Some(90.3731),
            status: "published".into(),
            images: vec![],
        },
    ]
}
