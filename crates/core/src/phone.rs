use std::fmt;

/// Error returned when a phone number is not a valid Bangladesh number.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PhoneError(pub String);

impl fmt::Display for PhoneError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for PhoneError {}

/// Normalizes a Bangladeshi phone number to the international form
/// `+8801XXXXXXXXX` (SDSP prefix `1[3-9]` followed by 8 digits).
///
/// Accepted input forms:
/// - `+8801712345678`
/// - `8801712345678`
/// - `01712345678`
///
/// Anything else (wrong length, invalid prefix digit, non-numeric input) is
/// rejected.
pub fn normalize_phone(raw: &str) -> Result<String, PhoneError> {
    let trimmed = raw.trim();
    let body = trimmed.strip_prefix('+').unwrap_or(trimmed);
    if body.is_empty()
        || !body
            .chars()
            .all(|c| c.is_ascii_digit() || c == ' ' || c == '-')
    {
        return Err(PhoneError(format!("invalid phone number: {raw}")));
    }
    let digits: String = body.chars().filter(|c| c.is_ascii_digit()).collect();
    let national: &str = if let Some(rest) = digits.strip_prefix("880") {
        rest
    } else if let Some(rest) = digits.strip_prefix('0') {
        rest
    } else {
        digits.as_str()
    };
    // National significant number: 1[3-9] followed by exactly 8 digits.
    let bytes = national.as_bytes();
    let valid = bytes.len() == 10
        && bytes[0] == b'1'
        && (b'3'..=b'9').contains(&bytes[1])
        && bytes[2..].iter().all(u8::is_ascii_digit);
    if !valid {
        return Err(PhoneError(format!("invalid BD phone number: {raw}")));
    }
    Ok(format!("+880{national}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_supported_forms() {
        assert_eq!(normalize_phone("+8801712345678").unwrap(), "+8801712345678");
        assert_eq!(normalize_phone("8801712345678").unwrap(), "+8801712345678");
        assert_eq!(normalize_phone("01712345678").unwrap(), "+8801712345678");
        assert_eq!(normalize_phone("1712345678").unwrap(), "+8801712345678");
        assert_eq!(normalize_phone("01812345678").unwrap(), "+8801812345678");
        assert_eq!(normalize_phone("01912345678").unwrap(), "+8801912345678");
    }

    #[test]
    fn tolerates_spaces_dashes_and_surrounding_whitespace() {
        assert_eq!(
            normalize_phone("  +880 1712-345678 ").unwrap(),
            "+8801712345678"
        );
    }

    #[test]
    fn rejects_invalid_numbers() {
        // second digit outside 3-9
        assert!(normalize_phone("01012345678").is_err());
        assert!(normalize_phone("+8801012345678").is_err());
        // wrong length
        assert!(normalize_phone("0171234567").is_err());
        assert!(normalize_phone("017123456789").is_err());
        assert!(normalize_phone("8801712345678901").is_err());
        // non-numeric
        assert!(normalize_phone("hello").is_err());
        assert!(normalize_phone("").is_err());
        assert!(normalize_phone("+").is_err());
        // not a BD mobile prefix at all
        assert!(normalize_phone("021712345678").is_err());
    }
}
