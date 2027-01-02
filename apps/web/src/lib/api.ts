import { browser } from '$app/environment';
import { env as publicEnv } from '$env/dynamic/public';
import { get, writable } from 'svelte/store';
import { auth } from './auth.svelte';
import { PLACEHOLDER_IMAGE } from './image';
import { applyListingFilters, SEED_LISTINGS } from './seed';
import type {
  AdminStats,
  AppNotification,
  AuthResponse,
  Conversation,
  Listing,
  ListingFilters,
  Message,
  NewListing,
  Offer,
  OtpRequestResult,
  PaginatedListings,
  Payment,
  PropertyType,
  Review,
  ReviewList,
  Role,
  User,
  Viewing
} from './types';

// Minimal ambient typing: `process` only exists in the Node server runtime and
// the guard in apiBase() never evaluates it in the browser.
declare const process: { env: Record<string, string | undefined> } | undefined;

/**
 * API base URL including the /api/v1 prefix.
 * - Browser: PUBLIC_API_URL when set, otherwise the same-origin /api proxy
 *   (vite dev proxy or a production reverse proxy).
 * - Server (SSR): PUBLIC_API_URL, then the server-only API_URL, then the local
 *   dev API at http://127.0.0.1:8080 (server fetch needs an absolute URL).
 */
function apiBase(): string {
  const explicit = publicEnv.PUBLIC_API_URL?.replace(/\/+$/, '');
  if (browser) {
    return explicit ? `${explicit}/api/v1` : '/api/v1';
  }
  const serverOnly =
    typeof process !== 'undefined' ? process.env?.API_URL?.replace(/\/+$/, '') : undefined;
  return `${explicit ?? serverOnly ?? 'http://127.0.0.1:8080'}/api/v1`;
}

// SSR calls go to the API during server render; allow more time than the
// browser timeout so a slow API does not silently drop SSR into demo data.
const TIMEOUT_MS = browser ? 2500 : 10000;

/** True once any call has fallen back to bundled demo data (UI may show a pill). */
export const demoMode = writable(false);

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The API could not be reached at all (network error, timeout, 5xx, non-JSON). */
class ApiUnavailable extends Error {}

let refreshPromise: Promise<boolean> | undefined;

function refreshAccessToken(): Promise<boolean> {
  if (!browser) return Promise.resolve(false);
  refreshPromise ??= (async () => {
    try {
      const res = await fetch(`${apiBase()}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { access_token?: unknown };
      if (typeof data.access_token !== 'string') return false;
      auth.setAccessToken(data.access_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = undefined;
    }
  })();
  return refreshPromise;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers = new Headers(init.headers);
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
    if (init.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (auth.accessToken) {
      headers.set('Authorization', `Bearer ${auth.accessToken}`);
    }
    const res = await fetch(`${apiBase()}${path}`, {
      ...init,
      headers,
      credentials: 'include',
      signal: controller.signal
    });
    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new ApiUnavailable(`Non-JSON response from ${path}`);
      }
    }
    if (res.status === 401 && browser && !path.startsWith('/auth/')) {
      if (await refreshAccessToken()) return request<T>(path, init);
    }
    if (!res.ok) {
      if (res.status >= 500) throw new ApiUnavailable(`HTTP ${res.status} from ${path}`);
      const message =
        (data as { error?: { message?: string }; message?: string } | null)?.error?.message ??
        (data as { message?: string } | null)?.message ??
        `Request failed with HTTP ${res.status}`;
      throw new ApiError(message, res.status);
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiUnavailable || err instanceof ApiError) throw err;
    throw new ApiUnavailable(err instanceof Error ? err.message : 'Network error');
  } finally {
    clearTimeout(timer);
  }
}

function isUnavailable(err: unknown): boolean {
  return err instanceof ApiUnavailable;
}

function markDemo(): void {
  // Module-level store: only mutate it in the browser so SSR HTML is stable.
  if (browser) demoMode.set(true);
}

/* ---------- API boundary normalization ----------
 * The backend may send/accept property_type lowercase ('apartment' | 'house' |
 * 'studio' | 'room'), kind/status in any case, and null images/amenities. The UI
 * uses capitalized property types and lowercase kind/status. Normalize here so
 * the rest of the app never sees raw API shapes. Demo/seed paths are already
 * well-formed and bypass this. */

/** Capitalize the first letter of a property type; map known values canonically. */
function normalizePropertyType(value: unknown): PropertyType {
  if (typeof value === 'string' && value.length > 0) {
    switch (value.toLowerCase()) {
      case 'apartment':
        return 'Apartment';
      case 'house':
        return 'House';
      case 'studio':
        return 'Studio';
      default:
        // unknown value (e.g. 'room'): keep it, capitalized first letter
        return (value[0]!.toUpperCase() + value.slice(1)) as PropertyType;
    }
  }
  return 'Apartment';
}

/** Normalize a raw API listing into the UI shape. */
function normalizeListing(raw: unknown): Listing {
  const l = raw as Omit<Listing, 'lat' | 'lng' | 'address' | 'size_sqft'> & {
    address?: string | null;
    size_sqft?: number | null;
    lat?: number | null;
    lng?: number | null;
  };
  const images = Array.isArray(l.images)
    ? l.images.filter((i): i is string => typeof i === 'string' && i.length > 0)
    : [];
  return {
    ...l,
    property_type: normalizePropertyType(l.property_type),
    kind: String(l.kind ?? 'rent').toLowerCase() as Listing['kind'],
    status: String(l.status ?? 'published').toLowerCase() as Listing['status'],
    address: typeof l.address === 'string' ? l.address : '',
    size_sqft: typeof l.size_sqft === 'number' ? l.size_sqft : 0,
    lat: typeof l.lat === 'number' ? l.lat : null,
    lng: typeof l.lng === 'number' ? l.lng : null,
    images: images.length > 0 ? images : [PLACEHOLDER_IMAGE],
    amenities: Array.isArray(l.amenities)
      ? l.amenities.filter((a): a is string => typeof a === 'string')
      : []
  };
}

/**
 * The Rust API wraps non-paginated list endpoints in `{items: [...]}`
 * (ItemsResponse); tolerate a bare array as well.
 */
function unwrapItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const items = (data as { items?: unknown }).items;
    if (Array.isArray(items)) return items;
  }
  return [];
}

function strOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Map an API ViewingDto/ViewingListItem into the UI Viewing shape. */
function normalizeViewing(raw: unknown): Viewing {
  const v = raw as Record<string, unknown>;
  const statusRaw = String(v.status ?? 'pending').toLowerCase();
  const status: Viewing['status'] =
    statusRaw === 'requested'
      ? 'pending'
      : statusRaw === 'confirmed' || statusRaw === 'cancelled'
        ? statusRaw
        : 'pending';
  return {
    id: String(v.id ?? ''),
    listing_id: String(v.listing_id ?? ''),
    listing_title: strOrUndefined(v.listing_title),
    scheduled_at: strOrUndefined(v.preferred_at) ?? strOrUndefined(v.scheduled_at),
    message: strOrUndefined(v.message),
    status,
    created_at: String(v.created_at ?? '')
  };
}

/** Map an API ConversationListItem into the UI Conversation shape. */
function normalizeConversation(raw: unknown): Conversation {
  const c = raw as Record<string, unknown>;
  return {
    id: String(c.id ?? ''),
    listing_id: String(c.listing_id ?? ''),
    listing_title: strOrUndefined(c.listing_title),
    owner_name: strOrUndefined(c.counterpart_name) ?? strOrUndefined(c.owner_name),
    last_message: strOrUndefined(c.last_message),
    updated_at:
      strOrUndefined(c.last_message_at) ?? strOrUndefined(c.updated_at) ?? String(c.created_at ?? '')
  };
}

/** Map an API MessageDto into the UI Message shape (sender relative to me). */
function normalizeMessage(raw: unknown): Message {
  const m = raw as Record<string, unknown>;
  return {
    id: String(m.id ?? ''),
    conversation_id: String(m.conversation_id ?? ''),
    body: String(m.body ?? ''),
    sender: m.sender_id === auth.user?.id ? 'me' : 'owner',
    created_at: String(m.created_at ?? '')
  };
}

/* ---------- demo persistence (localStorage, keys kuthuri.*) ---------- */

const KEYS = {
  favorites: 'kuthuri.favorites',
  viewings: 'kuthuri.viewings',
  conversations: 'kuthuri.conversations',
  messages: 'kuthuri.messages',
  listings: 'kuthuri.listings',
  adminStatus: 'kuthuri.admin_status',
  notifications: 'kuthuri.notifications',
  payments: 'kuthuri.payments',
  reviews: 'kuthuri.reviews',
  offers: 'kuthuri.offers'
} as const;

function readLocal<T>(key: string, fallback: T): T {
  if (!browser) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): void {
  if (!browser) return;
  localStorage.setItem(key, JSON.stringify(value));
}

/** All listings as the demo backend sees them: locally created + seed with admin overrides. */
function demoListings(): Listing[] {
  const overrides = readLocal<Record<string, Listing['status']>>(KEYS.adminStatus, {});
  const created = readLocal<Listing[]>(KEYS.listings, []);
  const seed = SEED_LISTINGS.map((l) => (overrides[l.id] ? { ...l, status: overrides[l.id] } : l));
  return [...created, ...seed];
}

function findDemoListing(id: string): Listing | undefined {
  return demoListings().find((l) => l.id === id);
}

const FALLBACK_IMAGE = PLACEHOLDER_IMAGE;

/* ---------- auth ---------- */

const DEMO_ACCOUNTS: Record<string, { role: Role; name: string }> = {
  '+8801700000001': { role: 'customer', name: 'Demo Customer' },
  '+8801700000002': { role: 'homeowner', name: 'Demo Homeowner' },
  '+8801700000003': { role: 'admin', name: 'Demo Admin' }
};

export async function requestOtp(phone: string): Promise<OtpRequestResult> {
  if (browser) {
    try {
      return await request<OtpRequestResult>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  // Demo OTP always "sends" with a visible dev code
  return { sent: true, dev_code: '123456' };
}

export async function verifyOtp(
  phone: string,
  code: string,
  name?: string,
  role?: Role
): Promise<AuthResponse> {
  if (browser) {
    try {
      return await request<AuthResponse>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code, name, role })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  // In demo the dev code is always shown, so any 6 digits are accepted
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError('Enter the 6-digit code sent to your phone.', 400);
  }
  const account = DEMO_ACCOUNTS[phone];
  const finalRole: Role = account?.role ?? role ?? 'customer';
  const user: User = {
    id: `demo-${finalRole}`,
    phone,
    name: name?.trim() || account?.name || `Demo ${finalRole}`,
    roles: [finalRole],
    verified: true
  };
  return {
    access_token: `demo-access-${Date.now()}`,
    refresh_token: `demo-refresh-${Date.now()}`,
    user
  };
}

export async function getMe(): Promise<User> {
  if (browser) {
    try {
      return await request<User>('/me');
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  if (!auth.user) throw new ApiError('Not authenticated', 401);
  return auth.user;
}

export function logout(): void {
  auth.logout();
  if (browser) {
    void fetch(`${apiBase()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true
    }).catch(() => undefined);
  }
}

export async function getHealth(): Promise<{ status: string }> {
  if (browser) {
    try {
      return await request<{ status: string }>('/health');
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  return { status: 'ok (demo mode)' };
}

/* ---------- listings ---------- */

export async function getListings(filters: ListingFilters = {}): Promise<PaginatedListings> {
  // Runs on the server during SSR too: apiBase() resolves to an absolute URL
  // there, so real API listings render in the initial HTML.
  try {
    const params = new URLSearchParams();
    if (filters.kind) params.set('kind', filters.kind);
    if (filters.area) params.set('area', filters.area);
    if (filters.q) params.set('q', filters.q);
    if (filters.min_price != null) params.set('min_price', String(filters.min_price));
    if (filters.max_price != null) params.set('max_price', String(filters.max_price));
    if (filters.beds != null) params.set('beds', String(filters.beds));
    if (filters.property_type)
      params.set('property_type', filters.property_type.toLowerCase());
    if (filters.page != null) params.set('page', String(filters.page));
    const qs = params.toString();
    const data = await request<unknown>(`/listings${qs ? `?${qs}` : ''}`);
    // Tolerate both a bare array and {items, total}
    if (Array.isArray(data)) {
      const items = data.map(normalizeListing);
      return { items, total: items.length };
    }
    const paged = data as { items?: unknown; total?: unknown };
    const items = Array.isArray(paged.items) ? paged.items.map(normalizeListing) : [];
    return {
      items,
      total: typeof paged.total === 'number' ? paged.total : items.length
    };
  } catch (err) {
    if (!isUnavailable(err)) throw err;
  }
  markDemo();
  const items = applyListingFilters(demoListings(), filters);
  return { items, total: items.length };
}

export async function getListing(id: string): Promise<Listing> {
  try {
    return normalizeListing(await request<unknown>(`/listings/${id}`));
  } catch (err) {
    if (!isUnavailable(err)) throw err;
  }
  markDemo();
  const listing = findDemoListing(id);
  if (!listing) throw new ApiError('Listing not found', 404);
  return listing;
}

export async function createListing(data: NewListing): Promise<Listing> {
  if (browser) {
    try {
      return normalizeListing(
        await request<unknown>('/listings', {
          method: 'POST',
          body: JSON.stringify({ ...data, property_type: data.property_type.toLowerCase() })
        })
      );
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const listing: Listing = {
    id: `local-${Date.now()}`,
    title: data.title,
    kind: data.kind,
    property_type: data.property_type,
    price_bdt: data.price_bdt,
    area: data.area,
    address: data.address,
    beds: data.beds,
    baths: data.baths,
    size_sqft: data.size_sqft,
    description: data.description,
    amenities: data.amenities,
    images: data.images && data.images.length > 0 ? data.images : [FALLBACK_IMAGE],
    // Demo creation has no verified location, so do not invent an exact pin.
    lat: null,
    lng: null,
    status: 'pending',
    owner: auth.user
      ? { id: auth.user.id, name: auth.user.name, verified: auth.user.verified }
      : { id: 'demo-owner', name: 'Demo owner', verified: true },
    created_at: new Date().toISOString()
  };
  writeLocal(KEYS.listings, [listing, ...readLocal<Listing[]>(KEYS.listings, [])]);
  return listing;
}

interface UploadResult {
  key: string;
  url: string;
  uploadUrl?: string;
  publicUrl?: string;
  method?: 'PUT';
  headers?: Record<string, string>;
}

async function uploadWithPresign(files: File[]): Promise<string[]> {
  const metadata = files.map((file) => ({
    filename: file.name,
    contentType: file.type,
    size: file.size
  }));
  const data = await request<{ items: UploadResult[] }>('/uploads/presign', {
    method: 'POST',
    body: JSON.stringify({ files: metadata })
  });
  return Promise.all(
    data.items.map(async (item, index) => {
      if (!item.uploadUrl || !item.publicUrl || item.method !== 'PUT') {
        throw new Error('Invalid presigned upload response.');
      }
      const res = await fetch(item.uploadUrl, {
        method: 'PUT',
        headers: item.headers,
        body: files[index],
        credentials: 'omit'
      });
      if (!res.ok) throw new Error(`Upload failed with HTTP ${res.status}.`);
      return item.publicUrl;
    })
  );
}

/** Upload listing photos locally, falling back to R2 presigning when available. */
export async function uploadListingImages(files: File[]): Promise<string[]> {
  if (files.length === 0) return [];
  const form = new FormData();
  for (const file of files) form.append('files', file);
  try {
    const data = await request<{ items: UploadResult[] }>('/uploads/local', {
      method: 'POST',
      body: form
    });
    return data.items.map((item) => item.url);
  } catch (localError) {
    try {
      return await uploadWithPresign(files);
    } catch {
      throw localError;
    }
  }
}

export async function getMyListings(): Promise<Listing[]> {
  if (browser) {
    try {
      const data = await request<unknown>('/me/listings');
      return unwrapItems(data).map(normalizeListing);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const mine = readLocal<Listing[]>(KEYS.listings, []).filter(
    (l) => l.owner.id === auth.user?.id
  );
  if (mine.length > 0) return mine;
  // Demo preview: show the first seed listings as the demo homeowner's listings
  return SEED_LISTINGS.slice(0, 4);
}

/* ---------- favorites ---------- */

export const favoriteIds = writable<Set<string>>(new Set<string>());

let favoritesRequested = false;

/** Load the current user's favorite ids once (used by heart toggles). */
export async function ensureFavoritesLoaded(): Promise<void> {
  if (!browser || favoritesRequested) return;
  favoritesRequested = true;
  try {
    const listings = await getFavorites();
    favoriteIds.set(new Set(listings.map((l) => l.id)));
  } catch {
    // leave empty; hearts simply start unsaved
  }
}

export async function getFavorites(): Promise<Listing[]> {
  if (browser) {
    try {
      const data = unwrapItems(await request<unknown>('/favorites'));
      const listings: Listing[] = [];
      for (const item of data) {
        if (item && typeof item === 'object' && 'id' in item) {
          // full listing object
          listings.push(normalizeListing(item));
        } else if (item && typeof item === 'object' && 'listing_id' in item) {
          // reference-only favorite: resolve the full listing
          try {
            listings.push(
              await getListing(String((item as { listing_id: unknown }).listing_id))
            );
          } catch {
            // skip favorites that cannot be resolved
          }
        }
      }
      return listings;
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const ids = readLocal<string[]>(KEYS.favorites, []);
  return demoListings().filter((l) => ids.includes(l.id));
}

export async function addFavorite(listingId: string): Promise<void> {
  if (browser) {
    try {
      await request('/favorites', {
        method: 'POST',
        body: JSON.stringify({ listing_id: listingId })
      });
      favoriteIds.update((ids) => new Set(ids).add(listingId));
      return;
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const ids = readLocal<string[]>(KEYS.favorites, []);
  if (!ids.includes(listingId)) writeLocal(KEYS.favorites, [...ids, listingId]);
  favoriteIds.update((prev) => new Set(prev).add(listingId));
}

export async function removeFavorite(listingId: string): Promise<void> {
  if (browser) {
    try {
      await request(`/favorites/${listingId}`, { method: 'DELETE' });
      favoriteIds.update((ids) => {
        const next = new Set(ids);
        next.delete(listingId);
        return next;
      });
      return;
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const ids = readLocal<string[]>(KEYS.favorites, []);
  writeLocal(
    KEYS.favorites,
    ids.filter((id) => id !== listingId)
  );
  favoriteIds.update((prev) => {
    const next = new Set(prev);
    next.delete(listingId);
    return next;
  });
}

/** Toggle favorite; resolves to the new saved state. */
export async function toggleFavorite(listingId: string): Promise<boolean> {
  const saved = get(favoriteIds).has(listingId);
  if (saved) await removeFavorite(listingId);
  else await addFavorite(listingId);
  return !saved;
}

/* ---------- viewings ---------- */

export async function requestViewing(
  listingId: string,
  data: { scheduled_at?: string; message?: string }
): Promise<Viewing> {
  if (browser) {
    try {
      return normalizeViewing(
        await request<unknown>(`/listings/${listingId}/viewings`, {
          method: 'POST',
          body: JSON.stringify({ preferred_at: data.scheduled_at, message: data.message })
        })
      );
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const viewing: Viewing = {
    id: `view-${Date.now()}`,
    listing_id: listingId,
    scheduled_at: data.scheduled_at,
    message: data.message,
    status: 'pending',
    created_at: new Date().toISOString()
  };
  writeLocal(KEYS.viewings, [viewing, ...readLocal<Viewing[]>(KEYS.viewings, [])]);
  return viewing;
}

export async function getViewings(): Promise<Viewing[]> {
  if (browser) {
    try {
      const data = await request<unknown>('/viewings');
      return unwrapItems(data).map(normalizeViewing);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const listings = demoListings();
  return readLocal<Viewing[]>(KEYS.viewings, []).map((v) => ({
    ...v,
    listing_title: listings.find((l) => l.id === v.listing_id)?.title
  }));
}

/* ---------- conversations & messages ---------- */

export async function getConversations(): Promise<Conversation[]> {
  if (browser) {
    try {
      const data = await request<unknown>('/conversations');
      return unwrapItems(data).map(normalizeConversation);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const listings = demoListings();
  return readLocal<Conversation[]>(KEYS.conversations, []).map((c) => {
    const listing = listings.find((l) => l.id === c.listing_id);
    return { ...c, listing_title: listing?.title, owner_name: listing?.owner.name };
  });
}

export async function startConversation(
  listingId: string,
  message?: string
): Promise<Conversation> {
  if (browser) {
    try {
      return await request<Conversation>('/conversations', {
        method: 'POST',
        body: JSON.stringify({ listing_id: listingId, message })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const conversations = readLocal<Conversation[]>(KEYS.conversations, []);
  const existing = conversations.find((c) => c.listing_id === listingId);
  if (existing) {
    if (message) await demoAppendMessage(existing.id, message);
    return existing;
  }
  const conversation: Conversation = {
    id: `conv-${Date.now()}`,
    listing_id: listingId,
    last_message: message,
    updated_at: new Date().toISOString()
  };
  writeLocal(KEYS.conversations, [conversation, ...conversations]);
  if (message) await demoAppendMessage(conversation.id, message);
  return conversation;
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  if (browser) {
    try {
      const data = await request<unknown>(`/conversations/${conversationId}/messages`);
      return unwrapItems(data).map(normalizeMessage);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const all = readLocal<Record<string, Message[]>>(KEYS.messages, {});
  return all[conversationId] ?? [];
}

export async function sendMessage(conversationId: string, body: string): Promise<Message> {
  if (browser) {
    try {
      return await request<Message>(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  return demoAppendMessage(conversationId, body);
}

function demoAppendMessage(conversationId: string, body: string): Message {
  const message: Message = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    conversation_id: conversationId,
    body,
    sender: 'me',
    created_at: new Date().toISOString()
  };
  const all = readLocal<Record<string, Message[]>>(KEYS.messages, {});
  writeLocal(KEYS.messages, {
    ...all,
    [conversationId]: [...(all[conversationId] ?? []), message]
  });
  const conversations = readLocal<Conversation[]>(KEYS.conversations, []);
  writeLocal(
    KEYS.conversations,
    conversations.map((c) =>
      c.id === conversationId
        ? { ...c, last_message: body, updated_at: message.created_at }
        : c
    )
  );
  return message;
}

/* ---------- admin ---------- */

export async function getAdminStats(): Promise<AdminStats> {
  if (browser) {
    try {
      const raw = await request<Record<string, unknown>>('/admin/stats');
      // The API returns listings_total/listings_pending/listings_published;
      // accept the UI names as well so both shapes work.
      const num = (v: unknown): number =>
        typeof v === 'number' && Number.isFinite(v) ? v : 0;
      return {
        total_listings: num(raw.listings_total ?? raw.total_listings),
        pending: num(raw.listings_pending ?? raw.pending),
        published: num(raw.listings_published ?? raw.published),
        users: num(raw.users)
      };
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const listings = demoListings();
  const owners = new Set(listings.map((l) => l.owner.id));
  if (auth.user) owners.add(auth.user.id);
  return {
    total_listings: listings.length,
    pending: listings.filter((l) => l.status === 'pending').length,
    published: listings.filter((l) => l.status === 'published').length,
    users: owners.size + Object.keys(DEMO_ACCOUNTS).length
  };
}

export async function getAdminListings(status?: string): Promise<Listing[]> {
  if (browser) {
    try {
      const qs = status ? `?status=${encodeURIComponent(status)}` : '';
      const data = await request<unknown>(`/admin/listings${qs}`);
      return unwrapItems(data).map(normalizeListing);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const listings = demoListings();
  return status ? listings.filter((l) => l.status === status) : listings;
}

async function moderateListing(id: string, decision: 'approve' | 'reject'): Promise<Listing> {
  if (browser) {
    try {
      return normalizeListing(
        await request<unknown>(`/admin/listings/${id}/${decision}`, { method: 'POST' })
      );
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const status: Listing['status'] = decision === 'approve' ? 'published' : 'rejected';
  const overrides = readLocal<Record<string, Listing['status']>>(KEYS.adminStatus, {});
  writeLocal(KEYS.adminStatus, { ...overrides, [id]: status });
  const listing = findDemoListing(id);
  if (!listing) throw new ApiError('Listing not found', 404);
  return { ...listing, status };
}

export function approveListing(id: string): Promise<Listing> {
  return moderateListing(id, 'approve');
}

export function rejectListing(id: string): Promise<Listing> {
  return moderateListing(id, 'reject');
}

export async function getAdminUsers(): Promise<User[]> {
  if (browser) {
    try {
      const data = await request<unknown>('/admin/users');
      // UserDto matches the UI User shape ({id, phone, name, roles, verified}).
      return unwrapItems(data) as User[];
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const demoUsers: User[] = Object.entries(DEMO_ACCOUNTS).map(([phone, account]) => ({
    id: `demo-${account.role}`,
    phone,
    name: account.name,
    roles: [account.role],
    verified: true
  }));
  const owners = [...new Map(SEED_LISTINGS.map((l) => [l.owner.id, l.owner])).values()];
  const ownerUsers: User[] = owners.map((owner, i) => ({
    id: owner.id,
    phone: `+8801711000${String(i + 1).padStart(2, '0')}`,
    name: owner.name,
    roles: ['homeowner' as Role],
    verified: owner.verified
  }));
  return [...demoUsers, ...ownerUsers];
}

/* ---------- Phase 3: notifications, payments, reviews & offers ---------- */

function demoId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return `${prefix}-${random}`;
}

function demoTimestamp(): string {
  return new Date().toISOString();
}

function isDemoRecord(id: string): boolean {
  return /^(seed-|local-|demo-)/.test(id);
}

function demoNotificationSeed(): AppNotification[] {
  const at = demoTimestamp();
  return [
    {
      id: `demo-notification-welcome-${auth.user?.id ?? 'demo-user'}`,
      user_id: auth.user?.id ?? 'demo-user',
      type: 'welcome',
      title: 'Welcome to Kuthuri',
      body: 'Your notification center is ready for viewing, message, and listing updates.',
      link: '/search',
      read_at: null,
      created_at: at
    },
    {
      id: `demo-notification-homes-${auth.user?.id ?? 'demo-user'}`,
      user_id: auth.user?.id ?? 'demo-user',
      type: 'listing_approved',
      title: 'New homes near you',
      body: 'Browse newly verified homes in Dhaka.',
      link: '/search',
      read_at: null,
      created_at: at
    }
  ];
}

function demoNotifications(): AppNotification[] {
  const stored = readLocal<AppNotification[] | null>(KEYS.notifications, null);
  if (stored) {
    const own = stored.filter((item) => item.user_id === auth.user?.id);
    if (own.length > 0 || stored.length === 0) return own;
  }
  return auth.user ? demoNotificationSeed() : [];
}

/** Map API owner-portal links to routes that exist in the web app. */
function webNotificationLink(link: string | null): string | null {
  if (!link) return null;
  if (link === '/owner/viewings') return '/owner#viewings';
  const ownerListing = link.match(/^\/owner\/listings\/([^/#]+)/);
  if (ownerListing) return `/listings/${ownerListing[1]}#offers`;
  return link;
}

export async function getNotifications(): Promise<{
  items: AppNotification[];
  unread_count: number;
}> {
  if (browser && auth.accessToken) {
    try {
      const data = await request<{ items: AppNotification[]; unread_count: number }>('/notifications');
      return {
        ...data,
        items: data.items.map((item) => ({ ...item, link: webNotificationLink(item.link) }))
      };
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  if (!auth.user) return { items: [], unread_count: 0 };
  markDemo();
  const items = demoNotifications();
  return { items, unread_count: items.filter((item) => !item.read_at).length };
}

export async function getUnreadNotificationCount(): Promise<number> {
  const result = await getNotifications();
  return result.unread_count;
}

export async function markNotificationRead(id: string): Promise<AppNotification> {
  if (browser && auth.accessToken) {
    try {
      const updated = await request<AppNotification>(`/notifications/${id}/read`, { method: 'POST' });
      return { ...updated, link: webNotificationLink(updated.link) };
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const items = demoNotifications();
  const existing = items.find((item) => item.id === id);
  if (!existing) throw new ApiError('Notification not found', 404);
  const updated = { ...existing, read_at: demoTimestamp() };
  writeLocal(KEYS.notifications, items.map((item) => (item.id === id ? updated : item)));
  return updated;
}

export async function markAllNotificationsRead(): Promise<{ updated: number; unread_count: number }> {
  if (browser && auth.accessToken) {
    try {
      return await request<{ updated: number; unread_count: number }>('/notifications/read-all', {
        method: 'POST'
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const items = demoNotifications();
  const at = demoTimestamp();
  writeLocal(
    KEYS.notifications,
    items.map((item) => ({ ...item, read_at: item.read_at ?? at }))
  );
  return { updated: items.filter((item) => !item.read_at).length, unread_count: 0 };
}

function demoPayments(): Payment[] {
  return readLocal<Payment[]>(KEYS.payments, []);
}

export async function createPromotionPayment(
  listingId: string,
  amountBdt: number,
  idempotencyKey?: string
): Promise<{ payment: Payment; redirect_url: string }> {
  if (!Number.isSafeInteger(amountBdt) || amountBdt <= 0) {
    throw new ApiError('amount_bdt must be a positive integer', 400);
  }
  if (browser && auth.accessToken) {
    try {
      return await request<{ payment: Payment; redirect_url: string }>('/payments/promotions', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: listingId,
          amount_bdt: amountBdt,
          ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {})
        })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  if (!auth.isHomeowner && !auth.isAdmin) {
    throw new ApiError('only homeowners can promote listings', 403);
  }
  const key = idempotencyKey || demoId('idem');
  const existing = demoPayments().find((payment) => payment.idempotency_key === key);
  if (existing) {
    return {
      payment: existing,
      redirect_url: String(existing.metadata.redirect_url ?? `/payments/${existing.id}?demo=1`)
    };
  }
  const at = demoTimestamp();
  const payment: Payment = {
    id: demoId('payment'),
    user_id: auth.user?.id ?? 'demo-owner',
    listing_id: listingId,
    purpose: 'promotion',
    amount_bdt: amountBdt,
    currency: 'BDT',
    status: 'pending',
    tran_id: `KUT-${demoId('tran')}`,
    gateway_session_id: null,
    gateway_transaction_id: null,
    idempotency_key: key,
    metadata: {},
    created_at: at,
    updated_at: at,
    paid_at: null
  };
  const redirectUrl = `/payments/${payment.id}?demo=1`;
  payment.metadata = { redirect_url: redirectUrl };
  writeLocal(KEYS.payments, [payment, ...demoPayments()]);
  return { payment, redirect_url: redirectUrl };
}

export async function getPayments(all = false): Promise<Payment[]> {
  if (browser && auth.accessToken) {
    try {
      const data = await request<unknown>(all ? '/admin/payments' : '/payments');
      return unwrapItems(data) as Payment[];
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  if (!auth.user) return [];
  markDemo();
  const items = demoPayments();
  return all || auth.isAdmin ? items : items.filter((payment) => payment.user_id === auth.user?.id);
}

export async function getPayment(id: string): Promise<Payment> {
  if (browser && auth.accessToken) {
    try {
      return await request<Payment>(`/payments/${id}`);
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const payment = demoPayments().find((item) => item.id === id);
  if (!payment) throw new ApiError('Payment not found', 404);
  return payment;
}

function demoReviews(): Review[] {
  return readLocal<Review[]>(KEYS.reviews, []);
}

export async function getReviews(listingId: string): Promise<ReviewList> {
  if (browser) {
    try {
      return await request<ReviewList>(`/listings/${listingId}/reviews`);
    } catch (err) {
      if (!isUnavailable(err) && !(err instanceof ApiError && err.status === 404 && isDemoRecord(listingId))) {
        throw err;
      }
    }
  }
  markDemo();
  const items = demoReviews().filter((review) => review.listing_id === listingId && !review.hidden);
  return {
    items,
    total: items.length,
    average_rating: items.length
      ? Math.round((items.reduce((sum, review) => sum + review.rating, 0) / items.length) * 100) / 100
      : 0
  };
}

export async function createReview(
  listingId: string,
  rating: number,
  comment: string
): Promise<Review> {
  if (browser && auth.accessToken) {
    try {
      return await request<Review>(`/listings/${listingId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  if (!auth.user || !auth.hasRole('customer')) {
    throw new ApiError('only customers can review listings', 403);
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment.trim()) {
    throw new ApiError('Enter a rating from 1 to 5 and a comment.', 400);
  }
  if (demoReviews().some((review) => review.listing_id === listingId && review.customer_id === auth.user?.id)) {
    throw new ApiError('you have already reviewed this listing', 409);
  }
  const at = demoTimestamp();
  const review: Review = {
    id: demoId('review'),
    listing_id: listingId,
    customer_id: auth.user.id,
    rating,
    comment: comment.trim(),
    response: null,
    response_at: null,
    hidden: false,
    created_at: at,
    updated_at: at
  };
  writeLocal(KEYS.reviews, [review, ...demoReviews()]);
  return review;
}

export async function respondToReview(id: string, response: string): Promise<Review> {
  if (browser && auth.accessToken) {
    try {
      return await request<Review>(`/reviews/${id}/response`, {
        method: 'POST',
        body: JSON.stringify({ response })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  if (!response.trim()) throw new ApiError('response must not be empty', 400);
  const review = demoReviews().find((item) => item.id === id);
  if (!review) throw new ApiError('Review not found', 404);
  const updated = { ...review, response: response.trim(), response_at: demoTimestamp(), updated_at: demoTimestamp() };
  writeLocal(KEYS.reviews, demoReviews().map((item) => (item.id === id ? updated : item)));
  return updated;
}

function demoOffers(): Offer[] {
  return readLocal<Offer[]>(KEYS.offers, []);
}

export async function getOffers(listingId: string): Promise<Offer[]> {
  if (browser && auth.accessToken) {
    try {
      return unwrapItems(await request<unknown>(`/listings/${listingId}/offers`)) as Offer[];
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  if (!auth.user) return [];
  markDemo();
  const items = demoOffers().filter((offer) => offer.listing_id === listingId);
  return auth.isHomeowner || auth.isAdmin
    ? items
    : items.filter((offer) => offer.customer_id === auth.user?.id);
}

export async function createOffer(
  listingId: string,
  amountBdt: number,
  message?: string
): Promise<Offer> {
  if (browser && auth.accessToken) {
    try {
      return await request<Offer>(`/listings/${listingId}/offers`, {
        method: 'POST',
        body: JSON.stringify({ amount_bdt: amountBdt, ...(message?.trim() ? { message: message.trim() } : {}) })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  if (!auth.user || !auth.hasRole('customer')) {
    throw new ApiError('only customers can make offers', 403);
  }
  if (!Number.isSafeInteger(amountBdt) || amountBdt <= 0) {
    throw new ApiError('amount_bdt must be a positive integer', 400);
  }
  if (demoOffers().some((offer) => offer.listing_id === listingId && offer.customer_id === auth.user?.id && ['pending', 'countered'].includes(offer.status))) {
    throw new ApiError('you already have an active offer for this listing', 409);
  }
  const at = demoTimestamp();
  const offer: Offer = {
    id: demoId('offer'),
    listing_id: listingId,
    customer_id: auth.user.id,
    amount_bdt: amountBdt,
    message: message?.trim() || null,
    status: 'pending',
    counter_amount_bdt: null,
    created_at: at,
    updated_at: at,
    decided_at: null
  };
  writeLocal(KEYS.offers, [offer, ...demoOffers()]);
  return offer;
}

export async function decideOffer(
  id: string,
  decision: 'accept' | 'decline' | 'counter',
  counterAmountBdt?: number
): Promise<Offer> {
  if (browser && auth.accessToken) {
    try {
      return await request<Offer>(`/offers/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(counterAmountBdt ? { counter_amount_bdt: counterAmountBdt } : {})
        })
      });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const offer = demoOffers().find((item) => item.id === id);
  if (!offer) throw new ApiError('Offer not found', 404);
  const updated: Offer = {
    ...offer,
    status: decision === 'accept' ? 'accepted' : decision === 'decline' ? 'declined' : 'countered',
    counter_amount_bdt: decision === 'counter' ? counterAmountBdt ?? offer.counter_amount_bdt : offer.counter_amount_bdt,
    decided_at: decision === 'counter' ? null : demoTimestamp(),
    updated_at: demoTimestamp()
  };
  writeLocal(KEYS.offers, demoOffers().map((item) => (item.id === id ? updated : item)));
  return updated;
}

export async function withdrawOffer(id: string): Promise<Offer> {
  if (browser && auth.accessToken) {
    try {
      return await request<Offer>(`/offers/${id}/withdraw`, { method: 'POST' });
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
  }
  markDemo();
  const offer = demoOffers().find((item) => item.id === id);
  if (!offer) throw new ApiError('Offer not found', 404);
  const updated = { ...offer, status: 'withdrawn' as const, decided_at: demoTimestamp(), updated_at: demoTimestamp() };
  writeLocal(KEYS.offers, demoOffers().map((item) => (item.id === id ? updated : item)));
  return updated;
}
