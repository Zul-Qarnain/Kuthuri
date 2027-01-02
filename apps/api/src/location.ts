import { hmacSha256 } from './domain.js';

export interface LocationPoint {
  lat: number | null;
  lng: number | null;
}

const EARTH_RADIUS_METRES = 6_371_008.8;
const MIN_OFFSET_METRES = 300;
const OFFSET_RANGE_METRES = 201;
const TWO_PI = Math.PI * 2;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function degrees(radiansValue: number): number {
  return (radiansValue * 180) / Math.PI;
}

function normalizeLongitude(longitude: number): number {
  return ((longitude + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
}

/**
 * Derive a public pin from a listing id and a server-only salt. HMAC makes the
 * offset deterministic without allowing clients to reproduce it from public
 * listing data. The spherical direct geodesic keeps the offset bounded even
 * near the poles and normalizes longitude after the move.
 */
export async function approximateLocation(
  listing: { id: string; lat: number | null; lng: number | null },
  locationSalt: string
): Promise<LocationPoint> {
  if (
    listing.lat === null ||
    listing.lng === null ||
    !Number.isFinite(listing.lat) ||
    !Number.isFinite(listing.lng) ||
    Math.abs(listing.lat) > 90 ||
    Math.abs(listing.lng) > 180
  ) {
    return { lat: null, lng: null };
  }

  const signature = await hmacSha256(
    locationSalt,
    `kuthuri-public-location-v1:${listing.id}`
  );
  const view = new DataView(signature.buffer, signature.byteOffset, signature.byteLength);
  const bearing = (view.getUint32(0) / 0x1_0000_0000) * TWO_PI;
  const distance =
    MIN_OFFSET_METRES + (view.getUint32(4) % OFFSET_RANGE_METRES);
  const angularDistance = distance / EARTH_RADIUS_METRES;
  const latitude = radians(listing.lat);
  const longitude = radians(listing.lng);

  const approximateLatitude = Math.asin(
    Math.sin(latitude) * Math.cos(angularDistance) +
      Math.cos(latitude) * Math.sin(angularDistance) * Math.cos(bearing)
  );
  const approximateLongitude =
    longitude +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitude),
      Math.cos(angularDistance) - Math.sin(latitude) * Math.sin(approximateLatitude)
    );

  return {
    lat: degrees(approximateLatitude),
    lng: degrees(normalizeLongitude(approximateLongitude))
  };
}
