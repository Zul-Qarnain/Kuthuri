use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, Serialize)]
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

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct User {
    pub id: String,
    pub phone: String,
    pub name: String,
    pub roles: Vec<String>,
    pub verified: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Notification {
    pub id: String,
    pub user_id: String,
    pub type_field: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub read_at: Option<String>,
    pub created_at: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Conversation {
    pub id: String,
    pub listing_id: String,
    pub listing_title: Option<String>,
    pub owner_name: Option<String>,
    pub last_message: Option<String>,
    pub updated_at: Option<String>,
}
