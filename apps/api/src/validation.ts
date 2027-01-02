/**
 * Input validation — port of crates/core/src/validation.rs and filter.rs.
 * Field errors render as "field: message" and are joined with "; ", exactly
 * like the Rust API's validation_error responses.
 */

import {
  isListingKind,
  isListingStatus,
  isPropertyType,
  type ListingKind,
  type ListingStatus,
  type PropertyType
} from './domain.js';
import { ApiError } from './errors.js';

export const MAX_PRICE_BDT = 10_000_000_000;
export const MAX_TITLE_LEN = 120;
export const MIN_TITLE_LEN = 5;
export const MAX_AREA_LEN = 60;
export const MAX_DESCRIPTION_LEN = 5_000;
export const MAX_AMENITIES = 30;
export const MAX_AMENITY_LEN = 40;
export const MAX_IMAGES = 20;
export const MAX_SIZE_SQFT = 1_000_000;
export const MAX_BEDS_BATHS = 20;

export interface FieldError {
  field: string;
  message: string;
}

function fieldError(field: string, message: string): FieldError {
  return { field, message };
}

function charLen(value: string): number {
  return [...value].length;
}

function isUnsignedInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function checkTitle(title: string): FieldError | undefined {
  const len = charLen(title);
  if (len >= MIN_TITLE_LEN && len <= MAX_TITLE_LEN) return undefined;
  return fieldError('title', `must be ${MIN_TITLE_LEN}..=${MAX_TITLE_LEN} characters, got ${len}`);
}

export function checkPrice(priceBdt: number): FieldError | undefined {
  if (priceBdt === 0) return fieldError('price_bdt', 'must be greater than 0');
  if (priceBdt > MAX_PRICE_BDT) return fieldError('price_bdt', `must be <= ${MAX_PRICE_BDT}`);
  return undefined;
}

export function checkBedsBeds(value: number, field: 'beds' | 'baths'): FieldError | undefined {
  if (value > MAX_BEDS_BATHS) return fieldError(field, `must be 0..=${MAX_BEDS_BATHS}`);
  return undefined;
}

export function checkSizeSqft(sizeSqft: number | null | undefined): FieldError | undefined {
  if (sizeSqft != null && (sizeSqft === 0 || sizeSqft > MAX_SIZE_SQFT)) {
    return fieldError('size_sqft', `must be 1..=${MAX_SIZE_SQFT} when provided`);
  }
  return undefined;
}

export function checkArea(area: string): FieldError | undefined {
  const trimmed = area.trim();
  if (trimmed.length === 0) return fieldError('area', 'must not be empty');
  if (charLen(trimmed) > MAX_AREA_LEN)
    return fieldError('area', `must be at most ${MAX_AREA_LEN} characters`);
  return undefined;
}

export function checkDescription(description: string | null | undefined): FieldError | undefined {
  if (description != null && charLen(description) > MAX_DESCRIPTION_LEN) {
    return fieldError('description', `must be at most ${MAX_DESCRIPTION_LEN} characters`);
  }
  return undefined;
}

export function checkAmenities(amenities: string[] | null | undefined): FieldError | undefined {
  if (amenities == null) return undefined;
  if (amenities.length > MAX_AMENITIES)
    return fieldError('amenities', `must have at most ${MAX_AMENITIES} items`);
  for (const item of amenities) {
    const len = charLen(item);
    if (len === 0 || len > MAX_AMENITY_LEN) {
      return fieldError('amenities', `each item must be 1..=${MAX_AMENITY_LEN} characters`);
    }
  }
  return undefined;
}

export function checkImages(images: string[] | null | undefined): FieldError | undefined {
  if (images == null) return undefined;
  if (images.length > MAX_IMAGES)
    return fieldError('images', `must have at most ${MAX_IMAGES} items`);
  for (const url of images) {
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return fieldError('images', `each image must be an http(s) URL, got "${url}"`);
    }
  }
  return undefined;
}

export function checkLatLng(
  lat: number | null | undefined,
  lng: number | null | undefined
): FieldError | undefined {
  if (lat == null && lng == null) return undefined;
  if (lat == null || lng == null) {
    return fieldError('lat/lng', 'lat and lng must be provided together');
  }
  if (lat < -90 || lat > 90) return fieldError('lat', 'must be within -90..=90');
  if (lng < -180 || lng > 180) return fieldError('lng', 'must be within -180..=180');
  return undefined;
}

/** Raw create-listing payload (wire format, snake_case). */
export interface NewListingInput {
  title: string;
  kind: string;
  property_type: string;
  price_bdt: number;
  area: string;
  address?: string | null;
  beds: number;
  baths: number;
  size_sqft?: number | null;
  description?: string | null;
  amenities?: string[] | null;
  images?: string[] | null;
  lat?: number | null;
  lng?: number | null;
}

export interface ValidatedNewListing {
  title: string;
  kind: ListingKind;
  property_type: PropertyType;
  price_bdt: number;
  area: string;
  address: string | null;
  beds: number;
  baths: number;
  size_sqft: number | null;
  description: string;
  amenities: string[];
  images: string[];
  lat: number | null;
  lng: number | null;
}

function validateUnsignedField(
  value: unknown,
  field: string,
  errors: FieldError[],
  check?: (value: number) => FieldError | undefined
): void {
  if (!isUnsignedInteger(value)) {
    errors.push(fieldError(field, 'must be a non-negative integer'));
  } else if (check) {
    const error = check(value);
    if (error) errors.push(error);
  }
}

function validateStringArray(
  value: unknown,
  field: 'amenities' | 'images',
  errors: FieldError[],
  check: (value: string[]) => FieldError | undefined
): void {
  if (value == null) return;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    errors.push(fieldError(field, 'must be an array of strings'));
    return;
  }
  const error = check(value);
  if (error) errors.push(error);
}

/** Validates a create-listing payload, collecting every problem like Rust. */
export function validateNewListing(input: NewListingInput): ValidatedNewListing {
  const errors: FieldError[] = [];
  const push = (e: FieldError | undefined) => {
    if (e) errors.push(e);
  };

  if (typeof input.title !== 'string') push(fieldError('title', 'must be a string'));
  else push(checkTitle(input.title));

  if (!isListingKind(input.kind)) push(fieldError('kind', `unknown listing kind: ${input.kind}`));
  if (!isPropertyType(input.property_type))
    push(fieldError('property_type', `unknown property type: ${input.property_type}`));

  validateUnsignedField(input.price_bdt, 'price_bdt', errors, checkPrice);
  if (typeof input.area !== 'string') push(fieldError('area', 'must be a string'));
  else push(checkArea(input.area));
  validateUnsignedField(input.beds, 'beds', errors, (v) => checkBedsBeds(v, 'beds'));
  validateUnsignedField(input.baths, 'baths', errors, (v) => checkBedsBeds(v, 'baths'));

  if (input.address != null && typeof input.address !== 'string') {
    push(fieldError('address', 'must be a string'));
  }
  if (input.size_sqft != null) {
    validateUnsignedField(input.size_sqft, 'size_sqft', errors, (v) => checkSizeSqft(v));
  }
  if (input.description != null && typeof input.description !== 'string') {
    push(fieldError('description', 'must be a string'));
  } else {
    push(checkDescription(input.description));
  }
  validateStringArray(input.amenities, 'amenities', errors, (v) => checkAmenities(v));
  validateStringArray(input.images, 'images', errors, (v) => checkImages(v));

  if (input.lat != null && !isFiniteNumber(input.lat)) {
    push(fieldError('lat', 'must be a number'));
  }
  if (input.lng != null && !isFiniteNumber(input.lng)) {
    push(fieldError('lng', 'must be a number'));
  }
  if (
    (input.lat == null || isFiniteNumber(input.lat)) &&
    (input.lng == null || isFiniteNumber(input.lng))
  ) {
    push(checkLatLng(input.lat, input.lng));
  }

  if (errors.length > 0) {
    throw ApiError.validation(errors.map((e) => `${e.field}: ${e.message}`).join('; '));
  }

  return {
    title: input.title,
    kind: input.kind as ListingKind,
    property_type: input.property_type as PropertyType,
    price_bdt: input.price_bdt,
    area: input.area,
    address: typeof input.address === 'string' ? input.address : null,
    beds: input.beds,
    baths: input.baths,
    size_sqft: typeof input.size_sqft === 'number' ? input.size_sqft : null,
    description: typeof input.description === 'string' ? input.description : '',
    amenities: Array.isArray(input.amenities) ? input.amenities : [],
    images: Array.isArray(input.images) ? input.images : [],
    lat: typeof input.lat === 'number' ? input.lat : null,
    lng: typeof input.lng === 'number' ? input.lng : null
  };
}

/** Partial update payload for PATCH /listings/:id (all fields optional). */
export interface PatchListingInput {
  title?: string;
  kind?: string;
  property_type?: string;
  price_bdt?: number;
  area?: string;
  address?: string;
  beds?: number;
  baths?: number;
  size_sqft?: number;
  description?: string;
  amenities?: string[];
  images?: string[];
  lat?: number;
  lng?: number;
  status?: string;
}

/** Validates every present, non-null field of a PATCH payload. */
export function validatePatchListing(input: PatchListingInput): PatchListingInput {
  const errors: FieldError[] = [];
  const push = (e: FieldError | undefined) => {
    if (e) errors.push(e);
  };
  // serde Option<T> treats JSON null as absent, just like an omitted field.
  const patch = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== null && value !== undefined)
  ) as PatchListingInput;

  if (patch.title !== undefined) {
    if (typeof patch.title !== 'string') push(fieldError('title', 'must be a string'));
    else push(checkTitle(patch.title));
  }
  if (patch.price_bdt !== undefined)
    validateUnsignedField(patch.price_bdt, 'price_bdt', errors, checkPrice);
  if (patch.beds !== undefined)
    validateUnsignedField(patch.beds, 'beds', errors, (v) => checkBedsBeds(v, 'beds'));
  if (patch.baths !== undefined)
    validateUnsignedField(patch.baths, 'baths', errors, (v) => checkBedsBeds(v, 'baths'));
  if (patch.size_sqft !== undefined)
    validateUnsignedField(patch.size_sqft, 'size_sqft', errors, (v) => checkSizeSqft(v));
  if (patch.area !== undefined) {
    if (typeof patch.area !== 'string') push(fieldError('area', 'must be a string'));
    else push(checkArea(patch.area));
  }
  if (patch.address !== undefined && typeof patch.address !== 'string')
    push(fieldError('address', 'must be a string'));
  if (patch.description !== undefined) {
    if (typeof patch.description !== 'string')
      push(fieldError('description', 'must be a string'));
    else push(checkDescription(patch.description));
  }
  validateStringArray(patch.amenities, 'amenities', errors, (v) => checkAmenities(v));
  validateStringArray(patch.images, 'images', errors, (v) => checkImages(v));

  if (patch.lat !== undefined && !isFiniteNumber(patch.lat))
    push(fieldError('lat', 'must be a number'));
  if (patch.lng !== undefined && !isFiniteNumber(patch.lng))
    push(fieldError('lng', 'must be a number'));
  if (
    patch.lat !== undefined ||
    patch.lng !== undefined
  ) {
    if (
      (patch.lat === undefined || isFiniteNumber(patch.lat)) &&
      (patch.lng === undefined || isFiniteNumber(patch.lng))
    ) {
      push(checkLatLng(patch.lat ?? null, patch.lng ?? null));
    }
  }
  if (patch.kind !== undefined && !isListingKind(patch.kind))
    push(fieldError('kind', `unknown listing kind: ${patch.kind}`));
  if (patch.property_type !== undefined && !isPropertyType(patch.property_type))
    push(fieldError('property_type', `unknown property type: ${patch.property_type}`));
  if (patch.status !== undefined && !isListingStatus(patch.status))
    push(fieldError('status', `unknown listing status: ${patch.status}`));

  if (errors.length > 0) {
    throw ApiError.validation(errors.map((e) => `${e.field}: ${e.message}`).join('; '));
  }
  return patch;
}

// ---------------------------------------------------------------------------
// Search filters (port of crates/core/src/filter.rs SearchFilter::validate)
// ---------------------------------------------------------------------------

export const MAX_PER_PAGE = 50;
export const MAX_RADIUS_KM = 500;

export interface SearchFilter {
  kind?: ListingKind;
  area?: string;
  q?: string;
  min_price?: number;
  max_price?: number;
  beds?: number;
  property_type?: PropertyType;
  lat?: number;
  lng?: number;
  radius_km?: number;
  page: number;
  per_page: number;
}

/** Parses and validates GET /listings query params. Throws on invalid input. */
export function parseSearchFilter(query: Record<string, string | undefined>): SearchFilter {
  // Axum deserializes the query before SearchFilter::validate runs. Keep that
  // distinction so malformed values have the same wire error as the Rust API.
  const deserializeError = (detail: string): never => {
    throw ApiError.validation(`Failed to deserialize query string: ${detail}`);
  };
  const unsigned = (key: string): number | undefined => {
    const raw = query[key];
    if (raw === undefined) return undefined;
    if (raw === '') deserializeError(`${key}: cannot parse integer from empty string`);
    if (!/^[0-9]+$/.test(raw)) deserializeError(`${key}: invalid digit found in string`);
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
      deserializeError(`${key}: number too large to fit in target type`);
    }
    return value;
  };
  const float = (key: string): number | undefined => {
    const raw = query[key];
    if (raw === undefined) return undefined;
    if (raw === '') deserializeError(`${key}: cannot parse float from empty string`);
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) {
      deserializeError(`${key}: invalid float literal`);
    }
    return Number(raw);
  };

  const kindRaw = query.kind;
  if (kindRaw !== undefined && !isListingKind(kindRaw)) {
    deserializeError(`kind: unknown variant \`${kindRaw}\`, expected \`rent\` or \`sale\``);
  }

  // These are the field order of the Rust ListQuery deserializer.
  const minPrice = unsigned('min_price');
  const maxPrice = unsigned('max_price');
  const beds = unsigned('beds');

  const typeRaw = query.property_type;
  if (typeRaw !== undefined && !isPropertyType(typeRaw)) {
    deserializeError(
      `property_type: unknown variant \`${typeRaw}\`, expected one of ` +
        '`apartment`, `house`, `duplex`, `studio`, `room`, `land`, `commercial`'
    );
  }

  const lat = float('lat');
  const lng = float('lng');
  const radiusKm = float('radius_km');
  const page = unsigned('page') ?? 1;
  let perPage = unsigned('per_page') ?? 20;

  const errors: string[] = [];
  if (page < 1) errors.push('page must be >= 1');
  perPage = Math.min(MAX_PER_PAGE, Math.max(1, perPage));
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    errors.push('min_price must be <= max_price');
  }
  const geoProvided = [lat, lng, radiusKm].some((v) => v !== undefined);
  if (geoProvided) {
    if (lat === undefined || lng === undefined || radiusKm === undefined) {
      errors.push('lat, lng and radius_km must be provided together');
    } else {
      if (lat < -90 || lat > 90) errors.push('lat must be within -90..=90');
      if (lng < -180 || lng > 180) errors.push('lng must be within -180..=180');
      if (radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) {
        errors.push(`radius_km must be in (0, ${MAX_RADIUS_KM}]`);
      }
    }
  }

  if (errors.length > 0) throw ApiError.validation(errors.join('; '));

  return {
    kind: isListingKind(kindRaw) ? kindRaw : undefined,
    area: query.area || undefined,
    q: query.q || undefined,
    min_price: minPrice,
    max_price: maxPrice,
    beds,
    property_type: isPropertyType(typeRaw) ? typeRaw : undefined,
    lat,
    lng,
    radius_km: radiusKm,
    page,
    per_page: perPage
  };
}

export function isGeoFilter(filter: SearchFilter): boolean {
  return filter.lat !== undefined && filter.lng !== undefined && filter.radius_km !== undefined;
}

export function filterOffset(filter: SearchFilter): number {
  return (filter.page - 1) * filter.per_page;
}

/** Parses the optional ?status= filter for GET /admin/listings. */
export function parseStatusFilter(raw: string | undefined): ListingStatus | undefined {
  if (raw === undefined) return undefined;
  if (!isListingStatus(raw)) {
    throw ApiError.validation(
      `Failed to deserialize query string: status: unknown variant \`${raw}\`, ` +
        'expected one of `pending`, `published`, `rejected`, `rented`, `sold`, `archived`'
    );
  }
  return raw;
}
