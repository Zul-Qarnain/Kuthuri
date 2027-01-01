use crate::listing::{ListingKind, PropertyType};
use serde::Deserialize;
use std::fmt;

/// Upper bound for a listing price (10 billion BDT) — guards against
/// accidental unit mistakes.
pub const MAX_PRICE_BDT: u64 = 10_000_000_000;
pub const MAX_TITLE_LEN: usize = 120;
pub const MIN_TITLE_LEN: usize = 5;
pub const MAX_AREA_LEN: usize = 60;
pub const MAX_DESCRIPTION_LEN: usize = 5_000;
pub const MAX_AMENITIES: usize = 30;
pub const MAX_AMENITY_LEN: usize = 40;
pub const MAX_IMAGES: usize = 20;
pub const MAX_SIZE_SQFT: u64 = 1_000_000;
pub const MAX_BEDS_BATHS: u32 = 20;

/// A single field-level validation problem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FieldError {
    pub field: String,
    pub message: String,
}

impl FieldError {
    pub fn new(field: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            field: field.into(),
            message: message.into(),
        }
    }
}

impl fmt::Display for FieldError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.field, self.message)
    }
}

impl std::error::Error for FieldError {}

/// Listing creation payload. Shared by the HTTP API (as the POST body) and
/// validated here so the rules live in one place.
#[derive(Debug, Clone, Deserialize)]
pub struct NewListingInput {
    pub title: String,
    pub kind: ListingKind,
    pub property_type: PropertyType,
    pub price_bdt: u64,
    pub area: String,
    pub address: Option<String>,
    pub beds: u32,
    pub baths: u32,
    pub size_sqft: Option<u64>,
    pub description: Option<String>,
    pub amenities: Option<Vec<String>>,
    pub images: Option<Vec<String>>,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
}

impl NewListingInput {
    /// Validates all fields, collecting every problem.
    pub fn validate(&self) -> Result<(), Vec<FieldError>> {
        let mut errors = Vec::new();
        push(check_title(&self.title), &mut errors);
        push(check_price(self.price_bdt), &mut errors);
        push(check_beds(self.beds), &mut errors);
        push(check_baths(self.baths), &mut errors);
        push(check_size_sqft(self.size_sqft), &mut errors);
        push(check_area(&self.area), &mut errors);
        push(check_description(self.description.as_deref()), &mut errors);
        push(check_amenities(self.amenities.as_deref()), &mut errors);
        push(check_images(self.images.as_deref()), &mut errors);
        push(check_lat_lng(self.lat, self.lng), &mut errors);
        if errors.is_empty() {
            Ok(())
        } else {
            Err(errors)
        }
    }
}

fn push(result: Result<(), FieldError>, errors: &mut Vec<FieldError>) {
    if let Err(e) = result {
        errors.push(e);
    }
}

pub fn check_title(title: &str) -> Result<(), FieldError> {
    let len = title.chars().count();
    if (MIN_TITLE_LEN..=MAX_TITLE_LEN).contains(&len) {
        Ok(())
    } else {
        Err(FieldError::new(
            "title",
            format!("must be {MIN_TITLE_LEN}..={MAX_TITLE_LEN} characters, got {len}"),
        ))
    }
}

pub fn check_price(price_bdt: u64) -> Result<(), FieldError> {
    if price_bdt == 0 {
        Err(FieldError::new("price_bdt", "must be greater than 0"))
    } else if price_bdt > MAX_PRICE_BDT {
        Err(FieldError::new(
            "price_bdt",
            format!("must be <= {MAX_PRICE_BDT}"),
        ))
    } else {
        Ok(())
    }
}

pub fn check_beds(beds: u32) -> Result<(), FieldError> {
    if beds <= MAX_BEDS_BATHS {
        Ok(())
    } else {
        Err(FieldError::new(
            "beds",
            format!("must be 0..={MAX_BEDS_BATHS}"),
        ))
    }
}

pub fn check_baths(baths: u32) -> Result<(), FieldError> {
    if baths <= MAX_BEDS_BATHS {
        Ok(())
    } else {
        Err(FieldError::new(
            "baths",
            format!("must be 0..={MAX_BEDS_BATHS}"),
        ))
    }
}

pub fn check_size_sqft(size_sqft: Option<u64>) -> Result<(), FieldError> {
    match size_sqft {
        Some(size) if size == 0 || size > MAX_SIZE_SQFT => Err(FieldError::new(
            "size_sqft",
            format!("must be 1..={MAX_SIZE_SQFT} when provided"),
        )),
        _ => Ok(()),
    }
}

pub fn check_area(area: &str) -> Result<(), FieldError> {
    let trimmed = area.trim();
    if trimmed.is_empty() {
        Err(FieldError::new("area", "must not be empty"))
    } else if trimmed.chars().count() > MAX_AREA_LEN {
        Err(FieldError::new(
            "area",
            format!("must be at most {MAX_AREA_LEN} characters"),
        ))
    } else {
        Ok(())
    }
}

pub fn check_description(description: Option<&str>) -> Result<(), FieldError> {
    if let Some(desc) = description {
        if desc.chars().count() > MAX_DESCRIPTION_LEN {
            return Err(FieldError::new(
                "description",
                format!("must be at most {MAX_DESCRIPTION_LEN} characters"),
            ));
        }
    }
    Ok(())
}

pub fn check_amenities(amenities: Option<&[String]>) -> Result<(), FieldError> {
    if let Some(items) = amenities {
        if items.len() > MAX_AMENITIES {
            return Err(FieldError::new(
                "amenities",
                format!("must have at most {MAX_AMENITIES} items"),
            ));
        }
        for item in items {
            let len = item.chars().count();
            if len == 0 || len > MAX_AMENITY_LEN {
                return Err(FieldError::new(
                    "amenities",
                    format!("each item must be 1..={MAX_AMENITY_LEN} characters"),
                ));
            }
        }
    }
    Ok(())
}

pub fn check_images(images: Option<&[String]>) -> Result<(), FieldError> {
    if let Some(items) = images {
        if items.len() > MAX_IMAGES {
            return Err(FieldError::new(
                "images",
                format!("must have at most {MAX_IMAGES} items"),
            ));
        }
        for url in items {
            if !url.starts_with("http://") && !url.starts_with("https://") {
                return Err(FieldError::new(
                    "images",
                    format!("each image must be an http(s) URL, got {url:?}"),
                ));
            }
        }
    }
    Ok(())
}

/// `lat`/`lng` must be provided together and within WGS84 bounds.
pub fn check_lat_lng(lat: Option<f64>, lng: Option<f64>) -> Result<(), FieldError> {
    match (lat, lng) {
        (None, None) => Ok(()),
        (Some(_), None) | (None, Some(_)) => Err(FieldError::new(
            "lat/lng",
            "lat and lng must be provided together",
        )),
        (Some(lat), Some(lng)) => {
            if !(-90.0..=90.0).contains(&lat) {
                Err(FieldError::new("lat", "must be within -90..=90"))
            } else if !(-180.0..=180.0).contains(&lng) {
                Err(FieldError::new("lng", "must be within -180..=180"))
            } else {
                Ok(())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_input() -> NewListingInput {
        NewListingInput {
            title: "Spacious apartment in Dhanmondi".to_string(),
            kind: ListingKind::Rent,
            property_type: PropertyType::Apartment,
            price_bdt: 45_000,
            area: "Dhanmondi".to_string(),
            address: Some("Road 5, Dhanmondi".to_string()),
            beds: 2,
            baths: 2,
            size_sqft: Some(1050),
            description: Some("Bright and airy flat near the lake.".to_string()),
            amenities: Some(vec!["lift".to_string(), "generator".to_string()]),
            images: Some(vec![
                "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1200".to_string(),
            ]),
            lat: Some(23.7461),
            lng: Some(90.3742),
        }
    }

    #[test]
    fn valid_input_passes() {
        assert!(valid_input().validate().is_ok());
    }

    #[test]
    fn title_rules() {
        let mut input = valid_input();
        input.title = "Hey".to_string();
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.title = "x".repeat(121);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.title = "x".repeat(120);
        assert!(input.validate().is_ok());
    }

    #[test]
    fn price_rules() {
        let mut input = valid_input();
        input.price_bdt = 0;
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.price_bdt = MAX_PRICE_BDT + 1;
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.price_bdt = MAX_PRICE_BDT;
        assert!(input.validate().is_ok());
    }

    #[test]
    fn beds_baths_rules() {
        let mut input = valid_input();
        input.beds = 21;
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.baths = 21;
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.beds = 0;
        input.baths = 0;
        assert!(input.validate().is_ok());
    }

    #[test]
    fn size_sqft_rules() {
        let mut input = valid_input();
        input.size_sqft = Some(0);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.size_sqft = Some(MAX_SIZE_SQFT + 1);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.size_sqft = None;
        assert!(input.validate().is_ok());
    }

    #[test]
    fn area_rules() {
        let mut input = valid_input();
        input.area = "   ".to_string();
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.area = "x".repeat(61);
        assert!(input.validate().is_err());
    }

    #[test]
    fn description_rules() {
        let mut input = valid_input();
        input.description = Some("x".repeat(5001));
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.description = None;
        assert!(input.validate().is_ok());
    }

    #[test]
    fn amenities_rules() {
        let mut input = valid_input();
        input.amenities = Some(vec!["lift".to_string(); 31]);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.amenities = Some(vec!["x".repeat(41)]);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.amenities = Some(vec![]);
        assert!(input.validate().is_ok());
    }

    #[test]
    fn images_rules() {
        let mut input = valid_input();
        input.images = Some(vec!["ftp://example.com/a.jpg".to_string()]);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.images = Some(vec!["https://example.com/a.jpg".to_string(); 21]);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.images = Some(vec![]);
        assert!(input.validate().is_ok());
    }

    #[test]
    fn lat_lng_rules() {
        let mut input = valid_input();
        input.lng = None;
        assert!(input.validate().is_err(), "lat without lng must fail");

        let mut input = valid_input();
        input.lat = Some(91.0);
        assert!(input.validate().is_err());

        let mut input = valid_input();
        input.lat = Some(-90.0);
        input.lng = Some(180.0);
        assert!(input.validate().is_ok());

        let mut input = valid_input();
        input.lat = None;
        input.lng = None;
        assert!(input.validate().is_ok());
    }

    #[test]
    fn collects_multiple_errors() {
        let mut input = valid_input();
        input.title = "Hey".to_string();
        input.price_bdt = 0;
        let errors = input.validate().unwrap_err();
        assert_eq!(errors.len(), 2);
        assert!(errors.iter().any(|e| e.field == "title"));
        assert!(errors.iter().any(|e| e.field == "price_bdt"));
    }
}
