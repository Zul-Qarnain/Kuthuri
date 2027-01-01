use chrono::{DateTime, SecondsFormat, Utc};
use sha2::{Digest, Sha256};

/// Formats a timestamp as RFC3339 UTC with second precision
/// (`2025-01-01T10:00:00Z`). Fixed-width UTC strings compare
/// lexicographically, which the SQL expiry checks rely on.
pub fn rfc3339(dt: DateTime<Utc>) -> String {
    dt.to_rfc3339_opts(SecondsFormat::Secs, true)
}

pub fn now_rfc3339() -> String {
    rfc3339(Utc::now())
}

pub fn sha256_hex(data: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data.as_bytes());
    hex::encode(hasher.finalize())
}
