use crate::listing::{ListingKind, PropertyType};

/// Search parameters for `GET /listings`, with validation.
#[derive(Debug, Clone, PartialEq)]
pub struct SearchFilter {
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
    pub page: u32,
    pub per_page: u32,
}

impl Default for SearchFilter {
    fn default() -> Self {
        Self {
            kind: None,
            area: None,
            q: None,
            min_price: None,
            max_price: None,
            beds: None,
            property_type: None,
            lat: None,
            lng: None,
            radius_km: None,
            page: 1,
            per_page: 20,
        }
    }
}

impl SearchFilter {
    pub const MAX_PER_PAGE: u32 = 50;
    pub const MAX_RADIUS_KM: f64 = 500.0;

    /// Validates the filter. `per_page` is clamped into `1..=50` (not an
    /// error); everything else produces a list of human-readable errors.
    pub fn validate(&mut self) -> Result<(), Vec<String>> {
        let mut errors = Vec::new();
        if self.page == 0 {
            errors.push("page must be >= 1".to_string());
        }
        self.per_page = self.per_page.clamp(1, Self::MAX_PER_PAGE);
        if let (Some(min), Some(max)) = (self.min_price, self.max_price) {
            if min > max {
                errors.push("min_price must be <= max_price".to_string());
            }
        }
        match (self.lat, self.lng, self.radius_km) {
            (Some(lat), Some(lng), Some(radius)) => {
                if !(-90.0..=90.0).contains(&lat) {
                    errors.push("lat must be within -90..=90".to_string());
                }
                if !(-180.0..=180.0).contains(&lng) {
                    errors.push("lng must be within -180..=180".to_string());
                }
                if radius <= 0.0 || radius > Self::MAX_RADIUS_KM {
                    errors.push(format!("radius_km must be in (0, {}]", Self::MAX_RADIUS_KM));
                }
            }
            (None, None, None) => {}
            _ => errors.push("lat, lng and radius_km must be provided together".to_string()),
        }
        if errors.is_empty() {
            Ok(())
        } else {
            Err(errors)
        }
    }

    /// True when a geo (radius) filter is active.
    pub fn is_geo(&self) -> bool {
        self.lat.is_some() && self.lng.is_some() && self.radius_km.is_some()
    }

    /// Row offset for the current page.
    pub fn offset(&self) -> u32 {
        self.page.saturating_sub(1) * self.per_page
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_filter() -> SearchFilter {
        SearchFilter::default()
    }

    #[test]
    fn defaults_are_valid() {
        let mut f = valid_filter();
        assert!(f.validate().is_ok());
        assert_eq!(f.page, 1);
        assert_eq!(f.per_page, 20);
    }

    #[test]
    fn page_must_be_positive() {
        let mut f = SearchFilter {
            page: 0,
            ..valid_filter()
        };
        assert!(f.validate().is_err());
    }

    #[test]
    fn per_page_is_clamped_not_rejected() {
        let mut f = SearchFilter {
            per_page: 500,
            ..valid_filter()
        };
        assert!(f.validate().is_ok());
        assert_eq!(f.per_page, SearchFilter::MAX_PER_PAGE);

        let mut f = SearchFilter {
            per_page: 0,
            ..valid_filter()
        };
        assert!(f.validate().is_ok());
        assert_eq!(f.per_page, 1);
    }

    #[test]
    fn min_price_must_not_exceed_max_price() {
        let mut f = SearchFilter {
            min_price: Some(50_000),
            max_price: Some(10_000),
            ..valid_filter()
        };
        assert!(f.validate().is_err());

        let mut f = SearchFilter {
            min_price: Some(10_000),
            max_price: Some(50_000),
            ..valid_filter()
        };
        assert!(f.validate().is_ok());
    }

    #[test]
    fn geo_params_must_be_complete_and_in_bounds() {
        let mut f = SearchFilter {
            lat: Some(23.7),
            ..valid_filter()
        };
        assert!(f.validate().is_err(), "lat without lng/radius must fail");

        let mut f = SearchFilter {
            lat: Some(91.0),
            lng: Some(90.4),
            radius_km: Some(5.0),
            ..valid_filter()
        };
        assert!(f.validate().is_err(), "lat out of bounds must fail");

        let mut f = SearchFilter {
            lat: Some(23.7),
            lng: Some(90.4),
            radius_km: Some(0.0),
            ..valid_filter()
        };
        assert!(f.validate().is_err(), "non-positive radius must fail");

        let mut f = SearchFilter {
            lat: Some(23.7),
            lng: Some(90.4),
            radius_km: Some(5.0),
            ..valid_filter()
        };
        assert!(f.validate().is_ok());
        assert!(f.is_geo());
    }

    #[test]
    fn offset_computation() {
        let f = SearchFilter {
            page: 3,
            per_page: 10,
            ..valid_filter()
        };
        assert_eq!(f.offset(), 20);
    }
}
