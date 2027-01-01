use crate::listing::ListingKind;

pub const LAKH: u64 = 100_000;
pub const CRORE: u64 = 10_000_000;

/// Formats a BDT price for display.
///
/// - Rent: Indian-style digit grouping with a `/month` suffix,
///   e.g. `৳45,000/month`, `৳1,00,000/month`.
/// - Sale: `৳X crore` for >= 1 crore (10,000,000), `৳X lakh` for >= 1 lakh
///   (100,000), otherwise Indian-style grouping, e.g. `৳1.85 crore`,
///   `৳65 lakh`, `৳45,000`.
///
/// Fractional lakh/crore values use up to two decimals, trailing zeros
/// trimmed (values are truncated, not rounded).
pub fn format_price_bdt(price_bdt: u64, kind: ListingKind) -> String {
    match kind {
        ListingKind::Rent => format!("৳{}/month", group_indian(price_bdt)),
        ListingKind::Sale => {
            if price_bdt >= CRORE {
                format!("৳{} crore", decimal_units(price_bdt, CRORE))
            } else if price_bdt >= LAKH {
                format!("৳{} lakh", decimal_units(price_bdt, LAKH))
            } else {
                format!("৳{}", group_indian(price_bdt))
            }
        }
    }
}

/// Groups digits Indian-style: last three digits, then pairs
/// (`45,000`, `1,00,000`, `65,00,000`).
fn group_indian(n: u64) -> String {
    let digits = n.to_string();
    let len = digits.len();
    if len <= 3 {
        return digits;
    }
    let (rest, last3) = digits.split_at(len - 3);
    let mut parts: Vec<&str> = Vec::new();
    let mut end = rest.len();
    while end > 0 {
        let start = end.saturating_sub(2);
        parts.push(&rest[start..end]);
        end = start;
    }
    parts.reverse();
    format!("{},{last3}", parts.join(","))
}

/// Expresses `price` in units of `unit` with up to two decimals, trimming
/// trailing zeros (`18_500_000 / 10_000_000` -> `1.85`, `24_000_000` -> `2.4`).
fn decimal_units(price: u64, unit: u64) -> String {
    let whole = price / unit;
    let frac = price % unit;
    if frac == 0 {
        return whole.to_string();
    }
    let hundredths = (frac * 100) / unit;
    if hundredths == 0 {
        return whole.to_string();
    }
    let frac_str = format!("{hundredths:02}");
    format!("{whole}.{}", frac_str.trim_end_matches('0'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rent_uses_grouped_form_with_month_suffix() {
        assert_eq!(format_price_bdt(45_000, ListingKind::Rent), "৳45,000/month");
        assert_eq!(
            format_price_bdt(100_000, ListingKind::Rent),
            "৳1,00,000/month"
        );
        assert_eq!(format_price_bdt(18_000, ListingKind::Rent), "৳18,000/month");
        assert_eq!(format_price_bdt(85_000, ListingKind::Rent), "৳85,000/month");
    }

    #[test]
    fn sale_uses_crore_for_large_prices() {
        assert_eq!(
            format_price_bdt(18_500_000, ListingKind::Sale),
            "৳1.85 crore"
        );
        assert_eq!(
            format_price_bdt(24_000_000, ListingKind::Sale),
            "৳2.4 crore"
        );
        assert_eq!(format_price_bdt(10_000_000, ListingKind::Sale), "৳1 crore");
        assert_eq!(
            format_price_bdt(12_000_000, ListingKind::Sale),
            "৳1.2 crore"
        );
    }

    #[test]
    fn sale_uses_lakh_for_mid_prices() {
        assert_eq!(format_price_bdt(6_500_000, ListingKind::Sale), "৳65 lakh");
        assert_eq!(format_price_bdt(7_200_000, ListingKind::Sale), "৳72 lakh");
        assert_eq!(format_price_bdt(8_500_000, ListingKind::Sale), "৳85 lakh");
        assert_eq!(format_price_bdt(100_000, ListingKind::Sale), "৳1 lakh");
        assert_eq!(format_price_bdt(1_850_000, ListingKind::Sale), "৳18.5 lakh");
    }

    #[test]
    fn sale_below_lakh_uses_grouped_form() {
        assert_eq!(format_price_bdt(45_000, ListingKind::Sale), "৳45,000");
        assert_eq!(format_price_bdt(999, ListingKind::Sale), "৳999");
    }

    #[test]
    fn indian_grouping() {
        assert_eq!(group_indian(0), "0");
        assert_eq!(group_indian(999), "999");
        assert_eq!(group_indian(45_000), "45,000");
        assert_eq!(group_indian(100_000), "1,00,000");
        assert_eq!(group_indian(6_500_000), "65,00,000");
        assert_eq!(group_indian(24_000_000), "2,40,00,000");
    }
}
