/**
 * Domain primitives ported from crates/core (Rust): enums, status transitions,
 * BD phone normalization, geo distance, timestamps, hashing and JWT.
 * Wire format uses snake_case field names, matching the Rust DTOs exactly.
 */

export type Role = 'customer' | 'homeowner' | 'admin';
export type ListingKind = 'rent' | 'sale';
export type ListingStatus =
  | 'pending'
  | 'published'
  | 'rejected'
  | 'rented'
  | 'sold'
  | 'archived';
export type PropertyType =
  | 'apartment'
  | 'house'
  | 'duplex'
  | 'studio'
  | 'room'
  | 'land'
  | 'commercial';

const ROLES: readonly Role[] = ['customer', 'homeowner', 'admin'];
const KINDS: readonly ListingKind[] = ['rent', 'sale'];
const STATUSES: readonly ListingStatus[] = [
  'pending',
  'published',
  'rejected',
  'rented',
  'sold',
  'archived'
];
const PROPERTY_TYPES: readonly PropertyType[] = [
  'apartment',
  'house',
  'duplex',
  'studio',
  'room',
  'land',
  'commercial'
];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
export function isListingKind(value: unknown): value is ListingKind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value);
}
export function isListingStatus(value: unknown): value is ListingStatus {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value);
}
export function isPropertyType(value: unknown): value is PropertyType {
  return typeof value === 'string' && (PROPERTY_TYPES as readonly string[]).includes(value);
}

export function canCreateListing(role: Role): boolean {
  return role === 'homeowner' || role === 'admin';
}
export function isAdmin(role: Role): boolean {
  return role === 'admin';
}

/**
 * Status transition rules (port of kuthuri_core::listing::can_transition):
 * - pending -> published (approve) and pending -> rejected
 * - published -> rented only for rent listings, published -> sold only for sale
 * - published -> archived
 * - rejected -> pending (resubmit)
 * - rented / sold -> archived
 * - archived is terminal
 */
export function canTransition(
  from: ListingStatus,
  to: ListingStatus,
  kind: ListingKind
): boolean {
  switch (`${from}->${to}`) {
    case 'pending->published':
    case 'pending->rejected':
    case 'published->archived':
    case 'rejected->pending':
    case 'rented->archived':
    case 'sold->archived':
      return true;
    case 'published->rented':
      return kind === 'rent';
    case 'published->sold':
      return kind === 'sale';
    default:
      return false;
  }
}

export function transitionErrorMessage(
  from: ListingStatus,
  to: ListingStatus,
  kind: ListingKind
): string {
  return `invalid listing status transition from ${from} to ${to} for kind ${kind}`;
}

// ---------------------------------------------------------------------------
// BD phone normalization (port of kuthuri_core::phone::normalize_phone)
// ---------------------------------------------------------------------------

export class PhoneError extends Error {}

/**
 * Normalizes a Bangladeshi phone number to `+8801XXXXXXXXX`.
 * Accepts `+8801712345678`, `8801712345678`, `01712345678`, `1712345678`,
 * tolerating spaces, dashes and surrounding whitespace.
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const body = trimmed.startsWith('+') ? trimmed.slice(1) : trimmed;
  if (
    body.length === 0 ||
    ![...body].every((c) => /[0-9 \-]/.test(c))
  ) {
    throw new PhoneError(`invalid phone number: ${raw}`);
  }
  const digits = [...body].filter((c) => /[0-9]/.test(c)).join('');
  let national: string;
  if (digits.startsWith('880')) national = digits.slice(3);
  else if (digits.startsWith('0')) national = digits.slice(1);
  else national = digits;
  // National significant number: 1[3-9] followed by exactly 8 digits.
  const valid =
    national.length === 10 &&
    national[0] === '1' &&
    national[1]! >= '3' &&
    national[1]! <= '9' &&
    /^[0-9]{8}$/.test(national.slice(2));
  if (!valid) {
    throw new PhoneError(`invalid BD phone number: ${raw}`);
  }
  return `+880${national}`;
}

// ---------------------------------------------------------------------------
// Geo (haversine, port of kuthuri_core::geo)
// ---------------------------------------------------------------------------

const EARTH_RADIUS_KM = 6371.0;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

// ---------------------------------------------------------------------------
// Timestamps: RFC3339 UTC with second precision (fixed width, lexicographic)
// ---------------------------------------------------------------------------

export function rfc3339(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function nowRfc3339(): string {
  return rfc3339(new Date());
}

export function addMinutes(iso: string, minutes: number): string {
  return rfc3339(new Date(new Date(iso).getTime() + minutes * 60_000));
}

export function addDays(iso: string, days: number): string {
  return rfc3339(new Date(new Date(iso).getTime() + days * 86_400_000));
}

// ---------------------------------------------------------------------------
// Ids, randomness and hashing (Web Crypto — works on Node and Workers)
// ---------------------------------------------------------------------------

export function uuid(): string {
  return crypto.randomUUID();
}

export function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomOtpCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0]! % 1_000_000).padStart(6, '0');
}

export async function sha256Hex(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** sha256(salt + code), hex — only hash and salt are stored for OTP codes. */
export function hashOtpCode(salt: string, code: string): Promise<string> {
  return sha256Hex(`${salt}${code}`);
}

// ---------------------------------------------------------------------------
// JWT (HS256), claims {sub, roles, iat, exp} — port of the Rust jsonwebtoken use
// ---------------------------------------------------------------------------

function base64url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(value: string): Uint8Array {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}

export interface JwtClaims {
  sub: string;
  roles: string[];
  iat: number;
  exp: number;
}

export async function signJwt(claims: JwtClaims, secret: string): Promise<string> {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify(claims));
  const data = `${header}.${payload}`;
  const signature = await hmacSha256(secret, data);
  return `${data}.${base64url(signature)}`;
}

export async function verifyJwt(token: string, secret: string): Promise<JwtClaims> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('invalid token');
  const [header, payload, signature] = parts as [string, string, string];
  const expected = await hmacSha256(secret, `${header}.${payload}`);
  const actual = fromBase64url(signature);
  if (expected.length !== actual.length) throw new Error('invalid token');
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected[i]! ^ actual[i]!;
  if (mismatch !== 0) throw new Error('invalid token');
  const claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as JwtClaims;
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp < now) throw new Error('expired token');
  return claims;
}
