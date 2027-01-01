/// Mean Earth radius in kilometers.
pub const EARTH_RADIUS_KM: f64 = 6371.0;

/// Great-circle distance between two WGS84 coordinates in kilometers,
/// computed with the haversine formula.
pub fn haversine_km(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    let dlat = (lat2 - lat1).to_radians();
    let dlng = (lng2 - lng1).to_radians();
    let a = (dlat / 2.0).sin().powi(2)
        + lat1.to_radians().cos() * lat2.to_radians().cos() * (dlng / 2.0).sin().powi(2);
    let c = 2.0 * a.sqrt().atan2((1.0 - a).sqrt());
    EARTH_RADIUS_KM * c
}

#[cfg(test)]
mod tests {
    use super::*;

    // Approximate area centroids used by the seed data.
    const DHANMONDI: (f64, f64) = (23.7461, 90.3742);
    const MIRPUR: (f64, f64) = (23.8223, 90.3654);
    const SAME_POINT: (f64, f64) = (23.8103, 90.4125); // Dhaka

    #[test]
    fn zero_for_identical_points() {
        let d = haversine_km(SAME_POINT.0, SAME_POINT.1, SAME_POINT.0, SAME_POINT.1);
        assert!(d.abs() < 1e-9, "expected 0, got {d}");
    }

    #[test]
    fn dhaka_area_distances_are_sane() {
        // Dhanmondi -> Mirpur is roughly 8.5 km as the crow flies.
        let d = haversine_km(DHANMONDI.0, DHANMONDI.1, MIRPUR.0, MIRPUR.1);
        assert!(
            (8.0..=9.0).contains(&d),
            "Dhanmondi->Mirpur expected ~8.5km, got {d}"
        );
        // Distance is symmetric.
        let back = haversine_km(MIRPUR.0, MIRPUR.1, DHANMONDI.0, DHANMONDI.1);
        assert!((d - back).abs() < 1e-9);
        // Dhanmondi -> Banani is roughly 5 km.
        let banani = haversine_km(DHANMONDI.0, DHANMONDI.1, 23.7937, 90.4066);
        assert!(
            (4.0..=6.5).contains(&banani),
            "Dhanmondi->Banani expected ~5km, got {banani}"
        );
    }
}
