use crate::ParseEnumError;

string_enum!(Role {
    Customer => "customer",
    Homeowner => "homeowner",
    Admin => "admin",
});

/// Backwards-compatible alias for the enum parse error of [`Role`].
pub type ParseRoleError = ParseEnumError;

impl Role {
    pub fn is_admin(self) -> bool {
        matches!(self, Self::Admin)
    }

    /// Only homeowners and admins may create listings.
    pub fn can_create_listing(self) -> bool {
        matches!(self, Self::Homeowner | Self::Admin)
    }

    /// Only admins may moderate listings and view users/stats.
    pub fn can_moderate(self) -> bool {
        self.is_admin()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serde_lowercase() {
        assert_eq!(
            serde_json::to_string(&Role::Homeowner).unwrap(),
            "\"homeowner\""
        );
        assert_eq!(
            serde_json::from_str::<Role>("\"admin\"").unwrap(),
            Role::Admin
        );
    }

    #[test]
    fn from_str_roundtrip() {
        for role in [Role::Customer, Role::Homeowner, Role::Admin] {
            assert_eq!(role.as_str().parse::<Role>().unwrap(), role);
        }
        assert!("superuser".parse::<Role>().is_err());
    }

    #[test]
    fn rbac_helpers() {
        assert!(Role::Admin.is_admin());
        assert!(!Role::Customer.is_admin());
        assert!(Role::Homeowner.can_create_listing());
        assert!(Role::Admin.can_create_listing());
        assert!(!Role::Customer.can_create_listing());
        assert!(Role::Admin.can_moderate());
        assert!(!Role::Homeowner.can_moderate());
    }
}
