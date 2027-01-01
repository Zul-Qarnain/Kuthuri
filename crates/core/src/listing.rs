use std::fmt;

string_enum!(ListingKind {
    Rent => "rent",
    Sale => "sale",
});

string_enum!(ListingStatus {
    Pending => "pending",
    Published => "published",
    Rejected => "rejected",
    Rented => "rented",
    Sold => "sold",
    Archived => "archived",
});

string_enum!(PropertyType {
    Apartment => "apartment",
    House => "house",
    Duplex => "duplex",
    Studio => "studio",
    Room => "room",
    Land => "land",
    Commercial => "commercial",
});

/// Error returned when a listing status transition is not allowed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TransitionError {
    pub from: ListingStatus,
    pub to: ListingStatus,
    pub kind: ListingKind,
}

impl fmt::Display for TransitionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "invalid listing status transition from {} to {} for kind {}",
            self.from, self.to, self.kind
        )
    }
}

impl std::error::Error for TransitionError {}

/// Whether a listing may move from `from` to `to` given its `kind`.
///
/// Rules:
/// - `pending -> published` (approve) and `pending -> rejected`
/// - `published -> rented` only for rent listings, `published -> sold` only
///   for sale listings
/// - `published -> archived`
/// - `rejected -> pending` (resubmit)
/// - `rented` / `sold -> archived`
/// - `archived` is terminal
pub fn can_transition(from: ListingStatus, to: ListingStatus, kind: ListingKind) -> bool {
    use ListingStatus::*;
    match (from, to) {
        (Pending, Published) | (Pending, Rejected) => true,
        (Published, Rented) => kind == ListingKind::Rent,
        (Published, Sold) => kind == ListingKind::Sale,
        (Published, Archived) => true,
        (Rejected, Pending) => true,
        (Rented, Archived) | (Sold, Archived) => true,
        _ => false,
    }
}

/// Fallible version of [`can_transition`].
pub fn transition(
    from: ListingStatus,
    to: ListingStatus,
    kind: ListingKind,
) -> Result<ListingStatus, TransitionError> {
    if can_transition(from, to, kind) {
        Ok(to)
    } else {
        Err(TransitionError { from, to, kind })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serde_lowercase() {
        assert_eq!(
            serde_json::to_string(&ListingStatus::Published).unwrap(),
            "\"published\""
        );
        assert_eq!(
            serde_json::from_str::<PropertyType>("\"duplex\"").unwrap(),
            PropertyType::Duplex
        );
        assert!(
            serde_json::from_str::<ListingKind>("\"lease\"").is_err(),
            "unknown kinds must not deserialize"
        );
    }

    #[test]
    fn pending_transitions() {
        assert!(can_transition(
            ListingStatus::Pending,
            ListingStatus::Published,
            ListingKind::Rent
        ));
        assert!(can_transition(
            ListingStatus::Pending,
            ListingStatus::Rejected,
            ListingKind::Sale
        ));
        assert!(!can_transition(
            ListingStatus::Pending,
            ListingStatus::Archived,
            ListingKind::Rent
        ));
    }

    #[test]
    fn kind_aware_transitions() {
        assert!(can_transition(
            ListingStatus::Published,
            ListingStatus::Rented,
            ListingKind::Rent
        ));
        assert!(!can_transition(
            ListingStatus::Published,
            ListingStatus::Rented,
            ListingKind::Sale
        ));
        assert!(can_transition(
            ListingStatus::Published,
            ListingStatus::Sold,
            ListingKind::Sale
        ));
        assert!(!can_transition(
            ListingStatus::Published,
            ListingStatus::Sold,
            ListingKind::Rent
        ));
    }

    #[test]
    fn archive_and_terminal_rules() {
        assert!(can_transition(
            ListingStatus::Published,
            ListingStatus::Archived,
            ListingKind::Rent
        ));
        assert!(can_transition(
            ListingStatus::Rented,
            ListingStatus::Archived,
            ListingKind::Rent
        ));
        assert!(can_transition(
            ListingStatus::Sold,
            ListingStatus::Archived,
            ListingKind::Sale
        ));
        assert!(can_transition(
            ListingStatus::Rejected,
            ListingStatus::Pending,
            ListingKind::Rent
        ));
        // archived is terminal
        for status in [
            ListingStatus::Pending,
            ListingStatus::Published,
            ListingStatus::Rejected,
            ListingStatus::Rented,
            ListingStatus::Sold,
            ListingStatus::Archived,
        ] {
            assert!(!can_transition(
                ListingStatus::Archived,
                status,
                ListingKind::Rent
            ));
        }
        // no skipping states
        assert!(!can_transition(
            ListingStatus::Pending,
            ListingStatus::Rented,
            ListingKind::Rent
        ));
        assert!(!can_transition(
            ListingStatus::Rejected,
            ListingStatus::Published,
            ListingKind::Rent
        ));
    }

    #[test]
    fn transition_returns_result() {
        assert_eq!(
            transition(
                ListingStatus::Pending,
                ListingStatus::Published,
                ListingKind::Rent
            )
            .unwrap(),
            ListingStatus::Published
        );
        let err = transition(
            ListingStatus::Published,
            ListingStatus::Pending,
            ListingKind::Rent,
        )
        .unwrap_err();
        assert_eq!(err.from, ListingStatus::Published);
        assert_eq!(err.to, ListingStatus::Pending);
    }
}
