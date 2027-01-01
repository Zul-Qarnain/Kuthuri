//! Pure domain layer for Kuthuri: enums, validation, pricing, phone
//! normalization and geo math. No I/O, no global state — fully unit-tested.

use std::fmt;

/// Error returned when parsing a string into one of the string enums.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseEnumError {
    pub enum_name: &'static str,
    pub value: String,
}

impl fmt::Display for ParseEnumError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "invalid value {:?} for {}", self.value, self.enum_name)
    }
}

impl std::error::Error for ParseEnumError {}

/// Generates a C-like enum whose variants serialize/deserialize as lowercase
/// strings, plus `as_str`, `Display` and `FromStr`.
macro_rules! string_enum {
    ($name:ident { $($variant:ident => $text:literal),+ $(,)? }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
        #[serde(rename_all = "lowercase")]
        pub enum $name {
            $($variant),+
        }

        impl $name {
            pub fn as_str(self) -> &'static str {
                match self {
                    $(Self::$variant => $text),+
                }
            }
        }

        impl std::fmt::Display for $name {
            fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
                f.write_str(self.as_str())
            }
        }

        impl std::str::FromStr for $name {
            type Err = crate::ParseEnumError;

            fn from_str(s: &str) -> Result<Self, Self::Err> {
                match s {
                    $($text => Ok(Self::$variant),)+
                    other => Err(crate::ParseEnumError {
                        enum_name: stringify!($name),
                        value: other.to_string(),
                    }),
                }
            }
        }
    };
}

pub mod filter;
pub mod geo;
pub mod listing;
pub mod phone;
pub mod price;
pub mod role;
pub mod validation;

pub use filter::SearchFilter;
pub use geo::haversine_km;
pub use listing::{
    can_transition, transition, ListingKind, ListingStatus, PropertyType, TransitionError,
};
pub use phone::{normalize_phone, PhoneError};
pub use price::format_price_bdt;
pub use role::{ParseRoleError, Role};
pub use validation::{FieldError, NewListingInput, MAX_PRICE_BDT};
