/**
 * Repository layer. `Store` is the data-access contract used by the route
 * handlers; `InMemoryStore` is the zero-setup dev implementation (seeded
 * identically to the Rust seed). `PostgresStore` implements the same interface
 * when DATABASE_URL is configured — see src/db/schema.ts and README "Storage".
 * Workers use the Neon HTTP implementation through worker-store.ts.
 *
 * Records use snake_case field names so they serialize to the exact Rust
 * DTO wire format without mapping code.
 */

import { haversineKm, type ListingKind, type ListingStatus, type PropertyType, type Role } from './domain.js';
import { seedRecords } from './seed.js';
import type { SearchFilter } from './validation.js';
import { filterOffset, isGeoFilter } from './validation.js';

// ---------------------------------------------------------------------------
// Records (wire format)
// ---------------------------------------------------------------------------

export interface UserRecord {
  id: string;
  phone: string;
  name: string;
  roles: Role[];
  verified: boolean;
  created_at: string;
}

export interface OtpRecord {
  id: string;
  phone: string;
  code_hash: string;
  salt: string;
  expires_at: string;
  attempts: number;
  created_at: string;
  consumed_at: string | null;
}

export interface RefreshTokenRecord {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface ListingRecord {
  id: string;
  owner_id: string;
  title: string;
  kind: ListingKind;
  property_type: PropertyType | string;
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
  status: ListingStatus;
  featured?: boolean;
  promoted_until?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OwnerDto {
  id: string;
  name: string;
  verified: boolean;
}

export type ListingDto = Omit<ListingRecord, 'owner_id' | 'updated_at'> & {
  owner: OwnerDto;
};

export interface FavoriteRecord {
  user_id: string;
  listing_id: string;
  created_at: string;
}

export interface ViewingRecord {
  id: string;
  listing_id: string;
  customer_id: string;
  preferred_at: string;
  message: string | null;
  status: string;
  created_at: string;
}

export type ViewingListItem = ViewingRecord & {
  listing_title: string;
  counterpart_name: string;
  role_in_viewing: 'customer' | 'owner';
};

export interface ConversationRecord {
  id: string;
  listing_id: string;
  customer_id: string;
  owner_id: string;
  created_at: string;
}

export type ConversationListItem = ConversationRecord & {
  listing_title: string;
  counterpart_name: string;
  last_message: string | null;
  last_message_at: string | null;
};

export interface MessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export interface PaymentRecord {
  id: string;
  user_id: string;
  listing_id: string;
  purpose: 'promotion';
  amount_bdt: number;
  currency: 'BDT';
  status: PaymentStatus;
  tran_id: string;
  gateway_session_id: string | null;
  gateway_transaction_id: string | null;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

export interface ReviewRecord {
  id: string;
  listing_id: string;
  customer_id: string;
  rating: number;
  comment: string;
  response: string | null;
  response_at: string | null;
  hidden: boolean;
  created_at: string;
  updated_at: string;
}

export type OfferStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'countered'
  | 'withdrawn';

export interface OfferRecord {
  id: string;
  listing_id: string;
  customer_id: string;
  amount_bdt: number;
  message: string | null;
  status: OfferStatus;
  counter_amount_bdt: number | null;
  created_at: string;
  updated_at: string;
  decided_at: string | null;
}

// ---------------------------------------------------------------------------
// Store contract
// ---------------------------------------------------------------------------

export type StoreResult<T> = T | Promise<T>;

export interface Store {
  // users & roles
  userById(id: string): StoreResult<UserRecord | undefined>;
  userByPhone(phone: string): StoreResult<UserRecord | undefined>;
  createUser(input: { phone: string; name: string; role: Role }): StoreResult<UserRecord>;
  addRole(userId: string, role: Role): StoreResult<void>;
  markVerified(userId: string): StoreResult<void>;
  listUsers(): StoreResult<UserRecord[]>;
  countUsers(): StoreResult<number>;
  // otp codes
  createOtp(rec: OtpRecord): StoreResult<void>;
  latestOtp(phone: string): StoreResult<OtpRecord | undefined>;
  countOtpsSince(phone: string, since: string): StoreResult<number>;
  setOtpAttempts(id: string, attempts: number): StoreResult<void>;
  consumeOtp(id: string, at: string): StoreResult<void>;
  // refresh tokens
  createRefreshToken(rec: RefreshTokenRecord): StoreResult<void>;
  refreshTokenByHash(hash: string): StoreResult<RefreshTokenRecord | undefined>;
  revokeRefreshToken(id: string, at: string): StoreResult<void>;
  // listings
  listingById(id: string): StoreResult<ListingRecord | undefined>;
  listListings(filter: SearchFilter): StoreResult<{ items: ListingRecord[]; total: number }>;
  createListing(rec: ListingRecord): StoreResult<void>;
  updateListing(id: string, patch: Partial<ListingRecord>): StoreResult<ListingRecord | undefined>;
  deleteListing(id: string): StoreResult<void>;
  listByOwner(ownerId: string): StoreResult<ListingRecord[]>;
  listAllListings(status?: ListingStatus): StoreResult<ListingRecord[]>;
  countListings(status?: ListingStatus): StoreResult<number>;
  listingDto(listing: ListingRecord): StoreResult<ListingDto>;
  // favorites
  listFavoriteListings(userId: string): StoreResult<ListingRecord[]>;
  addFavorite(userId: string, listingId: string): StoreResult<void>;
  removeFavorite(userId: string, listingId: string): StoreResult<void>;
  // viewings
  createViewing(rec: ViewingRecord): StoreResult<void>;
  listViewings(userId: string): StoreResult<ViewingListItem[]>;
  countViewings(): StoreResult<number>;
  // conversations & messages
  conversationByListingCustomer(listingId: string, customerId: string): StoreResult<ConversationRecord | undefined>;
  createConversation(rec: ConversationRecord): StoreResult<void>;
  conversationById(id: string): StoreResult<ConversationRecord | undefined>;
  listConversations(userId: string): StoreResult<ConversationListItem[]>;
  countConversations(): StoreResult<number>;
  addMessage(rec: MessageRecord): StoreResult<void>;
  listMessages(conversationId: string): StoreResult<MessageRecord[]>;
  // viewings & decisions
  viewingById(id: string): StoreResult<ViewingRecord | undefined>;
  updateViewing(id: string, patch: Partial<ViewingRecord>): StoreResult<ViewingRecord | undefined>;
  // payments
  paymentById(id: string): StoreResult<PaymentRecord | undefined>;
  paymentByTranId(tranId: string): StoreResult<PaymentRecord | undefined>;
  paymentByIdempotencyKey(key: string): StoreResult<PaymentRecord | undefined>;
  createPayment(rec: PaymentRecord): StoreResult<void>;
  updatePayment(id: string, patch: Partial<PaymentRecord>): StoreResult<PaymentRecord | undefined>;
  listPayments(userId: string): StoreResult<PaymentRecord[]>;
  listAllPayments(): StoreResult<PaymentRecord[]>;
  // notifications & push subscriptions
  createNotification(rec: NotificationRecord): StoreResult<void>;
  listNotifications(userId: string): StoreResult<NotificationRecord[]>;
  markNotificationRead(id: string, userId: string, at: string): StoreResult<NotificationRecord | undefined>;
  markAllNotificationsRead(userId: string, at: string): StoreResult<number>;
  countUnreadNotifications(userId: string): StoreResult<number>;
  savePushSubscription(rec: PushSubscriptionRecord): StoreResult<void>;
  deletePushSubscription(userId: string, endpoint: string): StoreResult<void>;
  listPushSubscriptions(userId?: string): StoreResult<PushSubscriptionRecord[]>;
  // reviews & offers
  reviewById(id: string): StoreResult<ReviewRecord | undefined>;
  reviewByListingCustomer(listingId: string, customerId: string): StoreResult<ReviewRecord | undefined>;
  createReview(rec: ReviewRecord): StoreResult<void>;
  updateReview(id: string, patch: Partial<ReviewRecord>): StoreResult<ReviewRecord | undefined>;
  deleteReview(id: string): StoreResult<void>;
  listReviews(listingId: string, includeHidden?: boolean): StoreResult<ReviewRecord[]>;
  listAllReviews(): StoreResult<ReviewRecord[]>;
  offerById(id: string): StoreResult<OfferRecord | undefined>;
  offerByListingCustomer(listingId: string, customerId: string): StoreResult<OfferRecord | undefined>;
  createOffer(rec: OfferRecord): StoreResult<void>;
  updateOffer(id: string, patch: Partial<OfferRecord>): StoreResult<OfferRecord | undefined>;
  listOffersForListing(listingId: string): StoreResult<OfferRecord[]>;
  listOffersForUser(userId: string): StoreResult<OfferRecord[]>;
}

// ---------------------------------------------------------------------------
// In-memory implementation (dev store)
// ---------------------------------------------------------------------------

const byCreatedAtDesc = (a: { created_at: string }, b: { created_at: string }) =>
  b.created_at.localeCompare(a.created_at);
const byCreatedAtAsc = (a: { created_at: string }, b: { created_at: string }) =>
  a.created_at.localeCompare(b.created_at);

export class InMemoryStore implements Store {
  private users = new Map<string, UserRecord>();
  private otps: OtpRecord[] = [];
  private refreshTokens: RefreshTokenRecord[] = [];
  private listings = new Map<string, ListingRecord>();
  private favorites: FavoriteRecord[] = [];
  private viewings: ViewingRecord[] = [];
  private conversations: ConversationRecord[] = [];
  private messages: MessageRecord[] = [];
  private payments: PaymentRecord[] = [];
  private notifications: NotificationRecord[] = [];
  private pushSubscriptions: PushSubscriptionRecord[] = [];
  private reviews: ReviewRecord[] = [];
  private offers: OfferRecord[] = [];

  constructor(seed = true) {
    if (seed) {
      const { users, listings } = seedRecords();
      for (const u of users) this.users.set(u.id, u);
      for (const l of listings) this.listings.set(l.id, l);
    }
  }

  // -- users ---------------------------------------------------------------

  userById(id: string): UserRecord | undefined {
    return this.users.get(id);
  }

  userByPhone(phone: string): UserRecord | undefined {
    return [...this.users.values()].find((u) => u.phone === phone);
  }

  createUser(input: { phone: string; name: string; role: Role }): UserRecord {
    const user: UserRecord = {
      id: crypto.randomUUID(),
      phone: input.phone,
      name: input.name,
      roles: [input.role],
      verified: true,
      created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    };
    this.users.set(user.id, user);
    return user;
  }

  addRole(userId: string, role: Role): void {
    const user = this.users.get(userId);
    if (user && !user.roles.includes(role)) user.roles.push(role);
  }

  markVerified(userId: string): void {
    const user = this.users.get(userId);
    if (user) user.verified = true;
  }

  listUsers(): UserRecord[] {
    return [...this.users.values()].sort(byCreatedAtAsc);
  }

  countUsers(): number {
    return this.users.size;
  }

  // -- otp codes -----------------------------------------------------------

  createOtp(rec: OtpRecord): void {
    this.otps.push(rec);
  }

  latestOtp(phone: string): OtpRecord | undefined {
    return this.otps
      .filter((o) => o.phone === phone && o.consumed_at === null)
      .sort(byCreatedAtDesc)[0];
  }

  countOtpsSince(phone: string, since: string): number {
    return this.otps.filter((o) => o.phone === phone && o.created_at >= since).length;
  }

  setOtpAttempts(id: string, attempts: number): void {
    const otp = this.otps.find((o) => o.id === id);
    if (otp) otp.attempts = attempts;
  }

  consumeOtp(id: string, at: string): void {
    const otp = this.otps.find((o) => o.id === id);
    if (otp) otp.consumed_at = at;
  }

  // -- refresh tokens --------------------------------------------------------

  createRefreshToken(rec: RefreshTokenRecord): void {
    this.refreshTokens.push(rec);
  }

  refreshTokenByHash(hash: string): RefreshTokenRecord | undefined {
    return this.refreshTokens.find((t) => t.token_hash === hash);
  }

  revokeRefreshToken(id: string, at: string): void {
    const token = this.refreshTokens.find((t) => t.id === id);
    if (token) token.revoked_at = at;
  }

  // -- listings --------------------------------------------------------------

  listingById(id: string): ListingRecord | undefined {
    return this.listings.get(id);
  }

  listListings(filter: SearchFilter): { items: ListingRecord[]; total: number } {
    // Public search only ever returns published listings.
    const q = filter.q?.toLowerCase();
    const area = filter.area?.toLowerCase();
    let matched = [...this.listings.values()].filter((l) => {
      if (l.status !== 'published') return false;
      if (filter.kind && l.kind !== filter.kind) return false;
      if (area && !l.area.toLowerCase().includes(area)) return false;
      if (
        q &&
        !(
          l.title.toLowerCase().includes(q) ||
          l.area.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q)
        )
      )
        return false;
      if (filter.min_price !== undefined && l.price_bdt < filter.min_price) return false;
      if (filter.max_price !== undefined && l.price_bdt > filter.max_price) return false;
      if (filter.beds !== undefined && l.beds < filter.beds) return false;
      if (filter.property_type && l.property_type !== filter.property_type) return false;
      return true;
    });
    matched.sort(byCreatedAtDesc);

    if (isGeoFilter(filter)) {
      const { lat, lng, radius_km } = filter as Required<Pick<SearchFilter, 'lat' | 'lng' | 'radius_km'>>;
      matched = matched.filter(
        (l) =>
          l.lat !== null &&
          l.lng !== null &&
          haversineKm(lat, lng, l.lat, l.lng) <= radius_km
      );
    }

    const total = matched.length;
    const offset = filterOffset(filter);
    const items = matched.slice(offset, offset + filter.per_page);
    return { items, total };
  }

  createListing(rec: ListingRecord): void {
    this.listings.set(rec.id, rec);
  }

  updateListing(id: string, patch: Partial<ListingRecord>): ListingRecord | undefined {
    const listing = this.listings.get(id);
    if (!listing) return undefined;
    Object.assign(listing, patch);
    return listing;
  }

  deleteListing(id: string): void {
    this.listings.delete(id);
    // Hard delete; favorites/viewings/conversations/messages cascade via FKs.
    this.favorites = this.favorites.filter((f) => f.listing_id !== id);
    this.viewings = this.viewings.filter((v) => v.listing_id !== id);
    const conversationIds = this.conversations
      .filter((c) => c.listing_id === id)
      .map((c) => c.id);
    this.conversations = this.conversations.filter((c) => c.listing_id !== id);
    this.messages = this.messages.filter((m) => !conversationIds.includes(m.conversation_id));
    this.payments = this.payments.filter((payment) => payment.listing_id !== id);
    this.reviews = this.reviews.filter((review) => review.listing_id !== id);
    this.offers = this.offers.filter((offer) => offer.listing_id !== id);
  }

  listByOwner(ownerId: string): ListingRecord[] {
    return [...this.listings.values()]
      .filter((l) => l.owner_id === ownerId)
      .sort(byCreatedAtDesc);
  }

  listAllListings(status?: ListingStatus): ListingRecord[] {
    return [...this.listings.values()]
      .filter((l) => !status || l.status === status)
      .sort(byCreatedAtDesc);
  }

  countListings(status?: ListingStatus): number {
    const all = [...this.listings.values()];
    return status ? all.filter((l) => l.status === status).length : all.length;
  }

  listingDto(listing: ListingRecord): ListingDto {
    const owner = this.users.get(listing.owner_id);
    const { owner_id: _ownerId, updated_at: _updatedAt, ...dto } = listing;
    return {
      ...dto,
      owner: {
        id: listing.owner_id,
        name: owner?.name ?? 'Unknown',
        verified: owner?.verified ?? false
      }
    };
  }

  // -- favorites ---------------------------------------------------------------

  listFavoriteListings(userId: string): ListingRecord[] {
    return this.favorites
      .filter((f) => f.user_id === userId)
      .sort(byCreatedAtDesc)
      .map((f) => this.listings.get(f.listing_id))
      .filter((l): l is ListingRecord => l !== undefined);
  }

  addFavorite(userId: string, listingId: string): void {
    // Idempotent: repeating the call keeps favorited=true.
    if (!this.favorites.some((f) => f.user_id === userId && f.listing_id === listingId)) {
      this.favorites.push({
        user_id: userId,
        listing_id: listingId,
        created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
      });
    }
  }

  removeFavorite(userId: string, listingId: string): void {
    this.favorites = this.favorites.filter(
      (f) => !(f.user_id === userId && f.listing_id === listingId)
    );
  }

  // -- viewings ----------------------------------------------------------------

  createViewing(rec: ViewingRecord): void {
    this.viewings.push(rec);
  }

  listViewings(userId: string): ViewingListItem[] {
    const asCustomer = this.viewings
      .filter((v) => v.customer_id === userId)
      .sort(byCreatedAtDesc)
      .map((v) => this.toViewingListItem(v, 'customer'));
    const asOwner = this.viewings
      .filter((v) => this.listings.get(v.listing_id)?.owner_id === userId)
      .sort(byCreatedAtDesc)
      .map((v) => this.toViewingListItem(v, 'owner'));
    return [...asCustomer, ...asOwner];
  }

  private toViewingListItem(
    viewing: ViewingRecord,
    role: 'customer' | 'owner'
  ): ViewingListItem {
    const listing = this.listings.get(viewing.listing_id);
    const counterpartId = role === 'customer' ? listing?.owner_id : viewing.customer_id;
    const counterpart = counterpartId ? this.users.get(counterpartId) : undefined;
    return {
      ...viewing,
      listing_title: listing?.title ?? '',
      counterpart_name: counterpart?.name ?? 'Unknown',
      role_in_viewing: role
    };
  }

  countViewings(): number {
    return this.viewings.length;
  }

  // -- conversations & messages --------------------------------------------------

  conversationByListingCustomer(
    listingId: string,
    customerId: string
  ): ConversationRecord | undefined {
    return this.conversations.find(
      (c) => c.listing_id === listingId && c.customer_id === customerId
    );
  }

  createConversation(rec: ConversationRecord): void {
    this.conversations.push(rec);
  }

  conversationById(id: string): ConversationRecord | undefined {
    return this.conversations.find((c) => c.id === id);
  }

  listConversations(userId: string): ConversationListItem[] {
    const items = this.conversations
      .filter((c) => c.customer_id === userId || c.owner_id === userId)
      .map((c) => {
        const listing = this.listings.get(c.listing_id);
        const counterpartId = c.customer_id === userId ? c.owner_id : c.customer_id;
        const counterpart = this.users.get(counterpartId);
        const last = this.messages
          .filter((m) => m.conversation_id === c.id)
          .reverse()
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
        return {
          ...c,
          listing_title: listing?.title ?? '',
          counterpart_name: counterpart?.name ?? 'Unknown',
          last_message: last?.body ?? null,
          last_message_at: last?.created_at ?? null
        };
      });
    // ORDER BY last_message_at DESC, NULLs last (SQLite semantics).
    items.sort((a, b) => {
      if (a.last_message_at === null && b.last_message_at === null) return 0;
      if (a.last_message_at === null) return 1;
      if (b.last_message_at === null) return -1;
      return b.last_message_at.localeCompare(a.last_message_at);
    });
    return items;
  }

  countConversations(): number {
    return this.conversations.length;
  }

  addMessage(rec: MessageRecord): void {
    this.messages.push(rec);
  }

  listMessages(conversationId: string): MessageRecord[] {
    // ORDER BY created_at ASC, insertion order breaks timestamp ties.
    return this.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  viewingById(id: string): ViewingRecord | undefined {
    return this.viewings.find((viewing) => viewing.id === id);
  }

  updateViewing(id: string, patch: Partial<ViewingRecord>): ViewingRecord | undefined {
    const viewing = this.viewingById(id);
    if (!viewing) return undefined;
    Object.assign(viewing, patch);
    return viewing;
  }

  paymentById(id: string): PaymentRecord | undefined {
    return this.payments.find((payment) => payment.id === id);
  }

  paymentByTranId(tranId: string): PaymentRecord | undefined {
    return this.payments.find((payment) => payment.tran_id === tranId);
  }

  paymentByIdempotencyKey(key: string): PaymentRecord | undefined {
    return this.payments.find((payment) => payment.idempotency_key === key);
  }

  createPayment(record: PaymentRecord): void {
    this.payments.push(record);
  }

  updatePayment(id: string, patch: Partial<PaymentRecord>): PaymentRecord | undefined {
    const payment = this.paymentById(id);
    if (!payment) return undefined;
    Object.assign(payment, patch);
    return payment;
  }

  listPayments(userId: string): PaymentRecord[] {
    return this.payments
      .filter((payment) => payment.user_id === userId)
      .sort(byCreatedAtDesc);
  }

  listAllPayments(): PaymentRecord[] {
    return [...this.payments].sort(byCreatedAtDesc);
  }

  createNotification(record: NotificationRecord): void {
    this.notifications.push(record);
  }

  listNotifications(userId: string): NotificationRecord[] {
    return this.notifications
      .filter((notification) => notification.user_id === userId)
      .sort(byCreatedAtDesc);
  }

  markNotificationRead(id: string, userId: string, at: string): NotificationRecord | undefined {
    const notification = this.notifications.find(
      (item) => item.id === id && item.user_id === userId
    );
    if (!notification) return undefined;
    notification.read_at ??= at;
    return notification;
  }

  markAllNotificationsRead(userId: string, at: string): number {
    let count = 0;
    for (const notification of this.notifications) {
      if (notification.user_id === userId && notification.read_at === null) {
        notification.read_at = at;
        count += 1;
      }
    }
    return count;
  }

  countUnreadNotifications(userId: string): number {
    return this.notifications.filter(
      (notification) => notification.user_id === userId && notification.read_at === null
    ).length;
  }

  savePushSubscription(record: PushSubscriptionRecord): void {
    const existing = this.pushSubscriptions.find(
      (subscription) =>
        subscription.user_id === record.user_id && subscription.endpoint === record.endpoint
    );
    if (existing) {
      existing.p256dh = record.p256dh;
      existing.auth = record.auth;
      return;
    }
    this.pushSubscriptions.push(record);
  }

  deletePushSubscription(userId: string, endpoint: string): void {
    this.pushSubscriptions = this.pushSubscriptions.filter(
      (subscription) =>
        !(subscription.user_id === userId && subscription.endpoint === endpoint)
    );
  }

  listPushSubscriptions(userId?: string): PushSubscriptionRecord[] {
    return this.pushSubscriptions.filter(
      (subscription) => userId === undefined || subscription.user_id === userId
    );
  }

  reviewById(id: string): ReviewRecord | undefined {
    return this.reviews.find((review) => review.id === id);
  }

  reviewByListingCustomer(listingId: string, customerId: string): ReviewRecord | undefined {
    return this.reviews.find(
      (review) => review.listing_id === listingId && review.customer_id === customerId
    );
  }

  createReview(record: ReviewRecord): void {
    this.reviews.push(record);
  }

  updateReview(id: string, patch: Partial<ReviewRecord>): ReviewRecord | undefined {
    const review = this.reviewById(id);
    if (!review) return undefined;
    Object.assign(review, patch);
    return review;
  }

  deleteReview(id: string): void {
    this.reviews = this.reviews.filter((review) => review.id !== id);
  }

  listReviews(listingId: string, includeHidden = false): ReviewRecord[] {
    return this.reviews
      .filter((review) => review.listing_id === listingId && (includeHidden || !review.hidden))
      .sort(byCreatedAtDesc);
  }

  listAllReviews(): ReviewRecord[] {
    return [...this.reviews].sort(byCreatedAtDesc);
  }

  offerById(id: string): OfferRecord | undefined {
    return this.offers.find((offer) => offer.id === id);
  }

  offerByListingCustomer(listingId: string, customerId: string): OfferRecord | undefined {
    return this.offers.find(
      (offer) => offer.listing_id === listingId && offer.customer_id === customerId
    );
  }

  createOffer(record: OfferRecord): void {
    this.offers.push(record);
  }

  updateOffer(id: string, patch: Partial<OfferRecord>): OfferRecord | undefined {
    const offer = this.offerById(id);
    if (!offer) return undefined;
    Object.assign(offer, patch);
    return offer;
  }

  listOffersForListing(listingId: string): OfferRecord[] {
    return this.offers.filter((offer) => offer.listing_id === listingId).sort(byCreatedAtDesc);
  }

  listOffersForUser(userId: string): OfferRecord[] {
    return this.offers
      .filter(
        (offer) =>
          offer.customer_id === userId ||
          this.listings.get(offer.listing_id)?.owner_id === userId
      )
      .sort(byCreatedAtDesc);
  }
}

/** Select persistent Postgres only when DATABASE_URL is explicitly configured. */
export async function createStore(options: { databaseUrl?: string } = {}): Promise<Store> {
  if (options.databaseUrl) {
    // Keep node:pg and its Node builtins out of the Cloudflare Worker bundle.
    // The specifier is intentionally runtime-loaded; Node/tsx resolve it normally.
    const postgresModulePath = './db/node-postgres-store.js';
    const postgresModule = (await import(/* @vite-ignore */ postgresModulePath)) as typeof import('./db/node-postgres-store.js');
    return postgresModule.createPostgresStore(options.databaseUrl);
  }
  return new InMemoryStore(true);
}
