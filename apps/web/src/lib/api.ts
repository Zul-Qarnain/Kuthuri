import { browser } from '$app/environment';
import { get, writable } from 'svelte/store';
import { auth } from './auth.svelte';
import { applyListingFilters, SEED_LISTINGS } from './seed';
import type {
  AdminStats,
  AuthResponse,
  Conversation,
  Listing,
  ListingFilters,
  Message,
  NewListing,
  OtpRequestResult,
  PaginatedListings,
  PropertyType,
  Role,
  User,
  Viewing
} from './types';

const BASE = '/api/v1';
const TIMEOUT_MS = 2500;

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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (auth.accessToken) {
      headers.set('Authorization', `Bearer ${auth.accessToken}`);
    }
    const res = await fetch(`${BASE}${path}`, { ...init, headers, signal: controller.signal });
    const text = await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new ApiUnavailable(`Non-JSON response from ${path}`);
      }
    }
    if (!res.ok) {
      if (res.status >= 500) throw new ApiUnavailable(`HTTP ${res.status} from ${path}`);
      const message =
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
  demoMode.set(true);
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
  const l = raw as Listing;
  return {
    ...l,
    property_type: normalizePropertyType(l.property_type),
    kind: String(l.kind ?? 'rent').toLowerCase() as Listing['kind'],
    status: String(l.status ?? 'published').toLowerCase() as Listing['status'],
    images: Array.isArray(l.images) ? l.images : [],
    amenities: Array.isArray(l.amenities) ? l.amenities : []
  };
}

/* ---------- demo persistence (localStorage, keys kuthuri.*) ---------- */

const KEYS = {
  favorites: 'kuthuri.favorites',
  viewings: 'kuthuri.viewings',
  conversations: 'kuthuri.conversations',
  messages: 'kuthuri.messages',
  listings: 'kuthuri.listings',
  adminStatus: 'kuthuri.admin_status'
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

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1522708323590-d8dbf17098e2?auto=format&fit=crop&w=1200&q=80';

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
  if (browser) {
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
  }
  markDemo();
  const items = applyListingFilters(demoListings(), filters);
  return { items, total: items.length };
}

export async function getListing(id: string): Promise<Listing> {
  if (browser) {
    try {
      return normalizeListing(await request<unknown>(`/listings/${id}`));
    } catch (err) {
      if (!isUnavailable(err)) throw err;
    }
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
    lat: 23.8103,
    lng: 90.4125,
    status: 'pending',
    owner: auth.user
      ? { id: auth.user.id, name: auth.user.name, verified: auth.user.verified }
      : { id: 'demo-owner', name: 'Demo owner', verified: true },
    created_at: new Date().toISOString()
  };
  writeLocal(KEYS.listings, [listing, ...readLocal<Listing[]>(KEYS.listings, [])]);
  return listing;
}

export async function getMyListings(): Promise<Listing[]> {
  if (browser) {
    try {
      const data = await request<unknown>('/me/listings');
      return Array.isArray(data) ? data.map(normalizeListing) : [];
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
      const data = await request<unknown>('/favorites');
      if (!Array.isArray(data)) return [];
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
      return await request<Viewing>(`/listings/${listingId}/viewings`, {
        method: 'POST',
        body: JSON.stringify(data)
      });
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
      return await request<Viewing[]>('/viewings');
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
      return await request<Conversation[]>('/conversations');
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
      return await request<Message[]>(`/conversations/${conversationId}/messages`);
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
      return await request<AdminStats>('/admin/stats');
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
      return Array.isArray(data) ? data.map(normalizeListing) : [];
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
      return await request<User[]>('/admin/users');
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
