import type { Listing } from '$lib/types';

export interface MapPoint {
  listing: Listing;
  lat: number;
  lng: number;
}

/**
 * Map pins use the coordinates supplied by the API DTO. Public API responses
 * already contain server-side approximate locations; do not apply another
 * browser-side offset, which would be reversible from public data.
 */
export function mapPoints(listings: Listing[]): MapPoint[] {
  return listings.flatMap((listing) => {
    if (
      typeof listing.lat !== 'number' ||
      typeof listing.lng !== 'number' ||
      !Number.isFinite(listing.lat) ||
      !Number.isFinite(listing.lng)
    ) {
      return [];
    }
    return [{ listing, lat: listing.lat, lng: listing.lng }];
  });
}
