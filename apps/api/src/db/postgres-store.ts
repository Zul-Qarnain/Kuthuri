import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  type SQL
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { NeonHttpDatabase } from 'drizzle-orm/neon-http';
import type { Pool } from 'pg';
import {
  haversineKm,
  nowRfc3339,
  type ListingKind,
  type ListingStatus,
  type PropertyType,
  type Role
} from '../domain.js';
import { seedRecords } from '../seed.js';
import type {
  ConversationListItem,
  ConversationRecord,
  FavoriteRecord,
  ListingDto,
  ListingRecord,
  MessageRecord,
  NotificationRecord,
  OfferRecord,
  OtpRecord,
  PaymentRecord,
  PushSubscriptionRecord,
  RefreshTokenRecord,
  ReviewRecord,
  Store,
  UserRecord,
  ViewingListItem,
  ViewingRecord
} from '../store.js';
import { filterOffset, isGeoFilter, type SearchFilter } from '../validation.js';
import * as schema from './schema.js';

export type StoreDatabase =
  | NodePgDatabase<typeof schema>
  | NeonHttpDatabase<typeof schema>;
type Database = NodePgDatabase<typeof schema>;

export interface StoreHooks {
  initialize?: () => Promise<void>;
  close?: () => Promise<void>;
}

/** Backwards-compatible Node factory; loaded at runtime to keep pg out of Workers. */
export async function createPostgresStore(databaseUrl: string): Promise<PostgresStore> {
  const modulePath = './node-postgres-store.js';
  const nodeModule = (await import(/* @vite-ignore */ modulePath)) as typeof import('./node-postgres-store.js');
  return nodeModule.createPostgresStore(databaseUrl);
}

type ListingRow = typeof schema.listings.$inferSelect;
type UserRow = typeof schema.users.$inferSelect;

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return stringArray(parsed);
    } catch {
      return [];
    }
  }
  return [];
}

export function listingRecord(row: ListingRow): ListingRecord {
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    kind: row.kind as ListingKind,
    property_type: row.property_type as PropertyType | string,
    price_bdt: Number(row.price_bdt),
    area: row.area,
    address: row.address,
    beds: row.beds,
    baths: row.baths,
    size_sqft: row.size_sqft,
    description: row.description,
    amenities: stringArray(row.amenities_json),
    images: stringArray(row.images_json),
    lat: row.lat,
    lng: row.lng,
    status: row.status as ListingStatus,
    ...(row.featured !== undefined ? { featured: row.featured } : {}),
    ...(row.promoted_until !== undefined ? { promoted_until: row.promoted_until } : {}),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function listingValues(record: ListingRecord): typeof schema.listings.$inferInsert {
  return {
    id: record.id,
    owner_id: record.owner_id,
    title: record.title,
    kind: record.kind,
    property_type: record.property_type,
    price_bdt: record.price_bdt,
    area: record.area,
    address: record.address,
    beds: record.beds,
    baths: record.baths,
    size_sqft: record.size_sqft,
    description: record.description,
    amenities_json: record.amenities,
    images_json: record.images,
    lat: record.lat,
    lng: record.lng,
    status: record.status,
    ...(record.featured !== undefined ? { featured: record.featured } : {}),
    ...(record.promoted_until !== undefined ? { promoted_until: record.promoted_until } : {}),
    created_at: record.created_at,
    updated_at: record.updated_at
  };
}

type PaymentRow = typeof schema.payments.$inferSelect;

function paymentRecord(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    user_id: row.user_id,
    listing_id: row.listing_id,
    purpose: row.purpose as PaymentRecord['purpose'],
    amount_bdt: Number(row.amount_bdt),
    currency: row.currency as PaymentRecord['currency'],
    status: row.status as PaymentRecord['status'],
    tran_id: row.tran_id,
    gateway_session_id: row.gateway_session_id,
    gateway_transaction_id: row.gateway_transaction_id,
    idempotency_key: row.idempotency_key,
    metadata: row.metadata_json,
    created_at: row.created_at,
    updated_at: row.updated_at,
    paid_at: row.paid_at
  };
}

function paymentValues(
  record: Partial<PaymentRecord>,
  partial = false
): Partial<typeof schema.payments.$inferInsert> {
  const values: Partial<typeof schema.payments.$inferInsert> = {};
  const keys = [
    'id',
    'user_id',
    'listing_id',
    'purpose',
    'amount_bdt',
    'currency',
    'status',
    'tran_id',
    'gateway_session_id',
    'gateway_transaction_id',
    'idempotency_key',
    'created_at',
    'updated_at',
    'paid_at'
  ] as const;
  for (const key of keys) {
    if (record[key] !== undefined) values[key] = record[key] as never;
  }
  if (record.metadata !== undefined) values.metadata_json = record.metadata;
  if (!partial) {
    values.id ??= record.id;
    values.user_id ??= record.user_id;
    values.listing_id ??= record.listing_id;
    values.purpose ??= record.purpose;
    values.amount_bdt ??= record.amount_bdt;
    values.currency ??= record.currency;
    values.status ??= record.status;
    values.tran_id ??= record.tran_id;
    values.idempotency_key ??= record.idempotency_key;
    values.created_at ??= record.created_at;
    values.updated_at ??= record.updated_at;
  }
  return values;
}

type OfferRow = typeof schema.offers.$inferSelect;

function offerRecord(row: OfferRow): OfferRecord {
  return {
    ...row,
    status: row.status as OfferRecord['status']
  };
}

function userRecord(row: UserRow, roles: string[]): UserRecord {
  return {
    id: row.id,
    phone: row.phone,
    name: row.name,
    roles: roles as Role[],
    verified: row.verified,
    created_at: row.created_at
  };
}

async function countRows(result: Promise<{ value: number }[]>): Promise<number> {
  const rows = await result;
  return Number(rows[0]?.value ?? 0);
}

/** Shared Drizzle implementation for node-postgres and Neon HTTP stores. */
export class PostgresStore implements Store {
  private initialization: Promise<void> | undefined;
  private readonly db: Database;
  private readonly hooks: StoreHooks;

  constructor(db: StoreDatabase, hooksOrPool: StoreHooks | Pool = {}) {
    // Node and Neon expose the same Drizzle query API at runtime. The union is
    // narrowed here so the existing query code remains strongly typed.
    this.db = db as Database;
    if ('end' in hooksOrPool && typeof hooksOrPool.end === 'function') {
      // Preserve the original PostgresStore(db, pool) API without importing
      // filesystem migration code into the Worker graph.
      const pool = hooksOrPool;
      this.hooks = {
        initialize: async () => {
          const migrationPath = './migrate.js';
          const migrationModule = (await import(/* @vite-ignore */ migrationPath)) as typeof import('./migrate.js');
          await migrationModule.applyPostgresMigrations(pool);
        },
        close: () => pool.end()
      };
    } else {
      this.hooks = hooksOrPool as StoreHooks;
    }
  }

  async initialize(): Promise<void> {
    this.initialization ??= (async () => {
      await this.hooks.initialize?.();
      await seedPostgres(this.db);
    })();
    return this.initialization;
  }

  private async ready(): Promise<void> {
    await this.initialize();
  }

  async close(): Promise<void> {
    await this.hooks.close?.();
  }

  async userById(id: string): Promise<UserRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
    const row = rows[0];
    if (!row) return undefined;
    const roles = await this.db
      .select()
      .from(schema.userRoles)
      .where(eq(schema.userRoles.user_id, id));
    return userRecord(row, roles.map((role) => role.role));
  }

  async userByPhone(phone: string): Promise<UserRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
    const row = rows[0];
    if (!row) return undefined;
    const roles = await this.db
      .select()
      .from(schema.userRoles)
      .where(eq(schema.userRoles.user_id, row.id));
    return userRecord(row, roles.map((role) => role.role));
  }

  async createUser(input: { phone: string; name: string; role: Role }): Promise<UserRecord> {
    await this.ready();
    const record: UserRecord = {
      id: crypto.randomUUID(),
      phone: input.phone,
      name: input.name,
      roles: [input.role],
      verified: true,
      created_at: nowRfc3339()
    };
    await this.db.insert(schema.users).values({
      id: record.id,
      phone: record.phone,
      name: record.name,
      verified: record.verified,
      created_at: record.created_at
    });
    await this.db.insert(schema.userRoles).values({ user_id: record.id, role: input.role });
    return record;
  }

  async addRole(userId: string, role: Role): Promise<void> {
    await this.ready();
    await this.db
      .insert(schema.userRoles)
      .values({ user_id: userId, role })
      .onConflictDoNothing();
  }

  async markVerified(userId: string): Promise<void> {
    await this.ready();
    await this.db.update(schema.users).set({ verified: true }).where(eq(schema.users.id, userId));
  }

  async listUsers(): Promise<UserRecord[]> {
    await this.ready();
    const userRows = await this.db.select().from(schema.users).orderBy(asc(schema.users.created_at));
    const roleRows = await this.db.select().from(schema.userRoles);
    return userRows.map((row) =>
      userRecord(
        row,
        roleRows.filter((role) => role.user_id === row.id).map((role) => role.role)
      )
    );
  }

  async countUsers(): Promise<number> {
    await this.ready();
    return countRows(this.db.select({ value: count() }).from(schema.users));
  }

  async createOtp(record: OtpRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.otpCodes).values(record);
  }

  async latestOtp(phone: string): Promise<OtpRecord | undefined> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.otpCodes)
      .where(and(eq(schema.otpCodes.phone, phone), isNull(schema.otpCodes.consumed_at)))
      .orderBy(desc(schema.otpCodes.created_at))
      .limit(1);
    return rows[0];
  }

  async countOtpsSince(phone: string, since: string): Promise<number> {
    await this.ready();
    return countRows(
      this.db
        .select({ value: count() })
        .from(schema.otpCodes)
        .where(and(eq(schema.otpCodes.phone, phone), gte(schema.otpCodes.created_at, since)))
    );
  }

  async setOtpAttempts(id: string, attempts: number): Promise<void> {
    await this.ready();
    await this.db.update(schema.otpCodes).set({ attempts }).where(eq(schema.otpCodes.id, id));
  }

  async consumeOtp(id: string, at: string): Promise<void> {
    await this.ready();
    await this.db.update(schema.otpCodes).set({ consumed_at: at }).where(eq(schema.otpCodes.id, id));
  }

  async createRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.refreshTokens).values(record);
  }

  async refreshTokenByHash(hash: string): Promise<RefreshTokenRecord | undefined> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.refreshTokens)
      .where(eq(schema.refreshTokens.token_hash, hash))
      .limit(1);
    return rows[0];
  }

  async revokeRefreshToken(id: string, at: string): Promise<void> {
    await this.ready();
    await this.db
      .update(schema.refreshTokens)
      .set({ revoked_at: at })
      .where(eq(schema.refreshTokens.id, id));
  }

  async listingById(id: string): Promise<ListingRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.listings).where(eq(schema.listings.id, id)).limit(1);
    const row = rows[0];
    return row ? listingRecord(row) : undefined;
  }

  async listListings(filter: SearchFilter): Promise<{ items: ListingRecord[]; total: number }> {
    await this.ready();
    const conditions: SQL[] = [eq(schema.listings.status, 'published')];
    if (filter.kind) conditions.push(eq(schema.listings.kind, filter.kind));
    if (filter.area) conditions.push(ilike(schema.listings.area, `%${filter.area}%`));
    if (filter.q) {
      const query = `%${filter.q}%`;
      const textCondition = or(
        ilike(schema.listings.title, query),
        ilike(schema.listings.area, query),
        ilike(schema.listings.description, query)
      );
      if (textCondition) conditions.push(textCondition);
    }
    if (filter.min_price !== undefined) conditions.push(gte(schema.listings.price_bdt, filter.min_price));
    if (filter.max_price !== undefined) conditions.push(lte(schema.listings.price_bdt, filter.max_price));
    if (filter.beds !== undefined) conditions.push(gte(schema.listings.beds, filter.beds));
    if (filter.property_type) conditions.push(eq(schema.listings.property_type, filter.property_type));
    const rows = await this.db
      .select()
      .from(schema.listings)
      .where(and(...conditions))
      .orderBy(desc(schema.listings.created_at));
    let matched = rows.map(listingRecord);
    if (isGeoFilter(filter)) {
      const { lat, lng, radius_km } = filter as Required<Pick<SearchFilter, 'lat' | 'lng' | 'radius_km'>>;
      matched = matched.filter(
        (listing) =>
          listing.lat !== null &&
          listing.lng !== null &&
          haversineKm(lat, lng, listing.lat, listing.lng) <= radius_km
      );
    }
    const total = matched.length;
    const offset = filterOffset(filter);
    return { items: matched.slice(offset, offset + filter.per_page), total };
  }

  async createListing(record: ListingRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.listings).values(listingValues(record));
  }

  async updateListing(id: string, patch: Partial<ListingRecord>): Promise<ListingRecord | undefined> {
    await this.ready();
    const values: Partial<typeof schema.listings.$inferInsert> = {};
    if (patch.title !== undefined) values.title = patch.title;
    if (patch.kind !== undefined) values.kind = patch.kind;
    if (patch.property_type !== undefined) values.property_type = patch.property_type;
    if (patch.price_bdt !== undefined) values.price_bdt = patch.price_bdt;
    if (patch.area !== undefined) values.area = patch.area;
    if (patch.address !== undefined) values.address = patch.address;
    if (patch.beds !== undefined) values.beds = patch.beds;
    if (patch.baths !== undefined) values.baths = patch.baths;
    if (patch.size_sqft !== undefined) values.size_sqft = patch.size_sqft;
    if (patch.description !== undefined) values.description = patch.description;
    if (patch.amenities !== undefined) values.amenities_json = patch.amenities;
    if (patch.images !== undefined) values.images_json = patch.images;
    if (patch.lat !== undefined) values.lat = patch.lat;
    if (patch.lng !== undefined) values.lng = patch.lng;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.featured !== undefined) values.featured = patch.featured;
    if (patch.promoted_until !== undefined) values.promoted_until = patch.promoted_until;
    if (patch.created_at !== undefined) values.created_at = patch.created_at;
    if (patch.updated_at !== undefined) values.updated_at = patch.updated_at;
    if (Object.keys(values).length === 0) return this.listingById(id);
    const rows = await this.db
      .update(schema.listings)
      .set(values)
      .where(eq(schema.listings.id, id))
      .returning();
    const row = rows[0];
    return row ? listingRecord(row) : undefined;
  }

  async deleteListing(id: string): Promise<void> {
    await this.ready();
    await this.db.delete(schema.listings).where(eq(schema.listings.id, id));
  }

  async listByOwner(ownerId: string): Promise<ListingRecord[]> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.listings)
      .where(eq(schema.listings.owner_id, ownerId))
      .orderBy(desc(schema.listings.created_at));
    return rows.map(listingRecord);
  }

  async listAllListings(status?: ListingStatus): Promise<ListingRecord[]> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.listings)
      .where(status ? eq(schema.listings.status, status) : undefined)
      .orderBy(desc(schema.listings.created_at));
    return rows.map(listingRecord);
  }

  async countListings(status?: ListingStatus): Promise<number> {
    await this.ready();
    return countRows(
      this.db
        .select({ value: count() })
        .from(schema.listings)
        .where(status ? eq(schema.listings.status, status) : undefined)
    );
  }

  async listingDto(listing: ListingRecord): Promise<ListingDto> {
    await this.ready();
    const owner = await this.userById(listing.owner_id);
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

  async listFavoriteListings(userId: string): Promise<ListingRecord[]> {
    await this.ready();
    const rows = await this.db
      .select({ listing: schema.listings })
      .from(schema.favorites)
      .innerJoin(schema.listings, eq(schema.favorites.listing_id, schema.listings.id))
      .where(eq(schema.favorites.user_id, userId))
      .orderBy(desc(schema.favorites.created_at));
    return rows.map((row) => listingRecord(row.listing));
  }

  async addFavorite(userId: string, listingId: string): Promise<void> {
    await this.ready();
    const record: FavoriteRecord = {
      user_id: userId,
      listing_id: listingId,
      created_at: nowRfc3339()
    };
    await this.db.insert(schema.favorites).values(record).onConflictDoNothing();
  }

  async removeFavorite(userId: string, listingId: string): Promise<void> {
    await this.ready();
    await this.db
      .delete(schema.favorites)
      .where(and(eq(schema.favorites.user_id, userId), eq(schema.favorites.listing_id, listingId)));
  }

  async createViewing(record: ViewingRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.viewings).values(record);
  }

  async listViewings(userId: string): Promise<ViewingListItem[]> {
    await this.ready();
    const viewingRows = await this.db.select().from(schema.viewings);
    const listingRows = await this.db.select().from(schema.listings);
    const userRows = await this.db.select().from(schema.users);
    const listingMap = new Map(listingRows.map((row) => [row.id, listingRecord(row)]));
    const userMap = new Map(userRows.map((row) => [row.id, row]));
    const toItem = (viewing: ViewingRecord, role: 'customer' | 'owner'): ViewingListItem => {
      const listing = listingMap.get(viewing.listing_id);
      const counterpartId = role === 'customer' ? listing?.owner_id : viewing.customer_id;
      const counterpart = counterpartId ? userMap.get(counterpartId) : undefined;
      return {
        ...viewing,
        listing_title: listing?.title ?? '',
        counterpart_name: counterpart?.name ?? 'Unknown',
        role_in_viewing: role
      };
    };
    const asCustomer = viewingRows
      .filter((viewing) => viewing.customer_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((viewing) => toItem(viewing, 'customer'));
    const asOwner = viewingRows
      .filter((viewing) => listingMap.get(viewing.listing_id)?.owner_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((viewing) => toItem(viewing, 'owner'));
    return [...asCustomer, ...asOwner];
  }

  async countViewings(): Promise<number> {
    await this.ready();
    return countRows(this.db.select({ value: count() }).from(schema.viewings));
  }

  async conversationByListingCustomer(
    listingId: string,
    customerId: string
  ): Promise<ConversationRecord | undefined> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.conversations)
      .where(
        and(
          eq(schema.conversations.listing_id, listingId),
          eq(schema.conversations.customer_id, customerId)
        )
      )
      .limit(1);
    return rows[0];
  }

  async createConversation(record: ConversationRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.conversations).values(record);
  }

  async conversationById(id: string): Promise<ConversationRecord | undefined> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.conversations)
      .where(eq(schema.conversations.id, id))
      .limit(1);
    return rows[0];
  }

  async listConversations(userId: string): Promise<ConversationListItem[]> {
    await this.ready();
    const conversationRows = await this.db
      .select()
      .from(schema.conversations)
      .where(or(eq(schema.conversations.customer_id, userId), eq(schema.conversations.owner_id, userId)));
    const listingRows = await this.db.select().from(schema.listings);
    const userRows = await this.db.select().from(schema.users);
    const messageRows = await this.db.select().from(schema.messages);
    const listingMap = new Map(listingRows.map((row) => [row.id, row]));
    const userMap = new Map(userRows.map((row) => [row.id, row]));
    const items = conversationRows.map((conversation) => {
      const listing = listingMap.get(conversation.listing_id);
      const counterpartId = conversation.customer_id === userId ? conversation.owner_id : conversation.customer_id;
      const counterpart = userMap.get(counterpartId);
      const last = messageRows
        .filter((message) => message.conversation_id === conversation.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return {
        ...conversation,
        listing_title: listing?.title ?? '',
        counterpart_name: counterpart?.name ?? 'Unknown',
        last_message: last?.body ?? null,
        last_message_at: last?.created_at ?? null
      };
    });
    items.sort((a, b) => {
      if (a.last_message_at === null && b.last_message_at === null) return 0;
      if (a.last_message_at === null) return 1;
      if (b.last_message_at === null) return -1;
      return b.last_message_at.localeCompare(a.last_message_at);
    });
    return items;
  }

  async countConversations(): Promise<number> {
    await this.ready();
    return countRows(this.db.select({ value: count() }).from(schema.conversations));
  }

  async addMessage(record: MessageRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.messages).values(record);
  }

  async listMessages(conversationId: string): Promise<MessageRecord[]> {
    await this.ready();
    const rows = await this.db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversation_id, conversationId))
      .orderBy(asc(schema.messages.created_at), asc(schema.messages.id));
    return rows;
  }

  async viewingById(id: string): Promise<ViewingRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.viewings).where(eq(schema.viewings.id, id)).limit(1);
    return rows[0];
  }

  async updateViewing(id: string, patch: Partial<ViewingRecord>): Promise<ViewingRecord | undefined> {
    await this.ready();
    const values: Partial<typeof schema.viewings.$inferInsert> = {};
    if (patch.listing_id !== undefined) values.listing_id = patch.listing_id;
    if (patch.customer_id !== undefined) values.customer_id = patch.customer_id;
    if (patch.preferred_at !== undefined) values.preferred_at = patch.preferred_at;
    if (patch.message !== undefined) values.message = patch.message;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.created_at !== undefined) values.created_at = patch.created_at;
    if (Object.keys(values).length === 0) return this.viewingById(id);
    const rows = await this.db.update(schema.viewings).set(values).where(eq(schema.viewings.id, id)).returning();
    return rows[0];
  }

  async paymentById(id: string): Promise<PaymentRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.payments).where(eq(schema.payments.id, id)).limit(1);
    return rows[0] ? paymentRecord(rows[0]) : undefined;
  }

  async paymentByTranId(tranId: string): Promise<PaymentRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.payments).where(eq(schema.payments.tran_id, tranId)).limit(1);
    return rows[0] ? paymentRecord(rows[0]) : undefined;
  }

  async paymentByIdempotencyKey(key: string): Promise<PaymentRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.payments).where(eq(schema.payments.idempotency_key, key)).limit(1);
    return rows[0] ? paymentRecord(rows[0]) : undefined;
  }

  async createPayment(record: PaymentRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.payments).values(paymentValues(record) as typeof schema.payments.$inferInsert);
  }

  async updatePayment(id: string, patch: Partial<PaymentRecord>): Promise<PaymentRecord | undefined> {
    await this.ready();
    const values = paymentValues(patch as PaymentRecord, true);
    if (Object.keys(values).length === 0) return this.paymentById(id);
    const rows = await this.db.update(schema.payments).set(values).where(eq(schema.payments.id, id)).returning();
    return rows[0] ? paymentRecord(rows[0]) : undefined;
  }

  async listPayments(userId: string): Promise<PaymentRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.payments).where(eq(schema.payments.user_id, userId)).orderBy(desc(schema.payments.created_at));
    return rows.map(paymentRecord);
  }

  async listAllPayments(): Promise<PaymentRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.payments).orderBy(desc(schema.payments.created_at));
    return rows.map(paymentRecord);
  }

  async createNotification(record: NotificationRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.notifications).values(record);
  }

  async listNotifications(userId: string): Promise<NotificationRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.notifications).where(eq(schema.notifications.user_id, userId)).orderBy(desc(schema.notifications.created_at));
    return rows;
  }

  async markNotificationRead(id: string, userId: string, at: string): Promise<NotificationRecord | undefined> {
    await this.ready();
    const existing = await this.db.select().from(schema.notifications)
      .where(and(eq(schema.notifications.id, id), eq(schema.notifications.user_id, userId)))
      .limit(1);
    if (!existing[0]) return undefined;
    if (existing[0].read_at !== null) return existing[0];
    const rows = await this.db.update(schema.notifications)
      .set({ read_at: at })
      .where(and(eq(schema.notifications.id, id), eq(schema.notifications.user_id, userId), isNull(schema.notifications.read_at)))
      .returning();
    return rows[0] ?? existing[0];
  }

  async markAllNotificationsRead(userId: string, at: string): Promise<number> {
    await this.ready();
    const rows = await this.db.update(schema.notifications)
      .set({ read_at: at })
      .where(and(eq(schema.notifications.user_id, userId), isNull(schema.notifications.read_at)))
      .returning({ id: schema.notifications.id });
    return rows.length;
  }

  async countUnreadNotifications(userId: string): Promise<number> {
    await this.ready();
    return countRows(this.db.select({ value: count() }).from(schema.notifications).where(and(eq(schema.notifications.user_id, userId), isNull(schema.notifications.read_at))));
  }

  async savePushSubscription(record: PushSubscriptionRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.pushSubscriptions).values(record).onConflictDoUpdate({
      target: [schema.pushSubscriptions.user_id, schema.pushSubscriptions.endpoint],
      set: { p256dh: record.p256dh, auth: record.auth }
    });
  }

  async deletePushSubscription(userId: string, endpoint: string): Promise<void> {
    await this.ready();
    await this.db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.user_id, userId), eq(schema.pushSubscriptions.endpoint, endpoint)));
  }

  async listPushSubscriptions(userId?: string): Promise<PushSubscriptionRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.pushSubscriptions).where(userId ? eq(schema.pushSubscriptions.user_id, userId) : undefined);
    return rows;
  }

  async reviewById(id: string): Promise<ReviewRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.reviews).where(eq(schema.reviews.id, id)).limit(1);
    return rows[0];
  }

  async reviewByListingCustomer(listingId: string, customerId: string): Promise<ReviewRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.reviews).where(and(eq(schema.reviews.listing_id, listingId), eq(schema.reviews.customer_id, customerId))).limit(1);
    return rows[0];
  }

  async createReview(record: ReviewRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.reviews).values(record);
  }

  async updateReview(id: string, patch: Partial<ReviewRecord>): Promise<ReviewRecord | undefined> {
    await this.ready();
    const values: Partial<typeof schema.reviews.$inferInsert> = {};
    if (patch.rating !== undefined) values.rating = patch.rating;
    if (patch.comment !== undefined) values.comment = patch.comment;
    if (patch.response !== undefined) values.response = patch.response;
    if (patch.response_at !== undefined) values.response_at = patch.response_at;
    if (patch.hidden !== undefined) values.hidden = patch.hidden;
    if (patch.updated_at !== undefined) values.updated_at = patch.updated_at;
    if (Object.keys(values).length === 0) return this.reviewById(id);
    const rows = await this.db.update(schema.reviews).set(values).where(eq(schema.reviews.id, id)).returning();
    return rows[0];
  }

  async deleteReview(id: string): Promise<void> {
    await this.ready();
    await this.db.delete(schema.reviews).where(eq(schema.reviews.id, id));
  }

  async listReviews(listingId: string, includeHidden = false): Promise<ReviewRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.reviews)
      .where(includeHidden ? eq(schema.reviews.listing_id, listingId) : and(eq(schema.reviews.listing_id, listingId), eq(schema.reviews.hidden, false)))
      .orderBy(desc(schema.reviews.created_at));
    return rows;
  }

  async listAllReviews(): Promise<ReviewRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.reviews).orderBy(desc(schema.reviews.created_at));
    return rows;
  }

  async offerById(id: string): Promise<OfferRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.offers).where(eq(schema.offers.id, id)).limit(1);
    return rows[0] ? offerRecord(rows[0]) : undefined;
  }

  async offerByListingCustomer(listingId: string, customerId: string): Promise<OfferRecord | undefined> {
    await this.ready();
    const rows = await this.db.select().from(schema.offers).where(and(eq(schema.offers.listing_id, listingId), eq(schema.offers.customer_id, customerId))).limit(1);
    return rows[0] ? offerRecord(rows[0]) : undefined;
  }

  async createOffer(record: OfferRecord): Promise<void> {
    await this.ready();
    await this.db.insert(schema.offers).values(record);
  }

  async updateOffer(id: string, patch: Partial<OfferRecord>): Promise<OfferRecord | undefined> {
    await this.ready();
    const values: Partial<typeof schema.offers.$inferInsert> = {};
    if (patch.amount_bdt !== undefined) values.amount_bdt = patch.amount_bdt;
    if (patch.message !== undefined) values.message = patch.message;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.counter_amount_bdt !== undefined) values.counter_amount_bdt = patch.counter_amount_bdt;
    if (patch.decided_at !== undefined) values.decided_at = patch.decided_at;
    if (patch.updated_at !== undefined) values.updated_at = patch.updated_at;
    if (Object.keys(values).length === 0) return this.offerById(id);
    const rows = await this.db.update(schema.offers).set(values).where(eq(schema.offers.id, id)).returning();
    return rows[0] ? offerRecord(rows[0]) : undefined;
  }

  async listOffersForListing(listingId: string): Promise<OfferRecord[]> {
    await this.ready();
    const rows = await this.db.select().from(schema.offers).where(eq(schema.offers.listing_id, listingId)).orderBy(desc(schema.offers.created_at));
    return rows.map(offerRecord);
  }

  async listOffersForUser(userId: string): Promise<OfferRecord[]> {
    await this.ready();
    const ownedRows = await this.db.select({ id: schema.listings.id }).from(schema.listings).where(eq(schema.listings.owner_id, userId));
    const predicates = [eq(schema.offers.customer_id, userId)];
    if (ownedRows.length > 0) predicates.push(inArray(schema.offers.listing_id, ownedRows.map((row) => row.id)));
    const rows = await this.db.select().from(schema.offers).where(or(...predicates)).orderBy(desc(schema.offers.created_at));
    return rows.map(offerRecord);
  }
}

/** Insert the deterministic demo records without overwriting existing data. */
export async function seedPostgres(db: Database): Promise<void> {
  const { users, listings } = seedRecords();
  for (const user of users) {
    await db
      .insert(schema.users)
      .values({
        id: user.id,
        phone: user.phone,
        name: user.name,
        verified: user.verified,
        created_at: user.created_at
      })
      .onConflictDoNothing();
    for (const role of user.roles) {
      await db.insert(schema.userRoles).values({ user_id: user.id, role }).onConflictDoNothing();
    }
  }
  for (const listing of listings) {
    await db.insert(schema.listings).values(listingValues(listing)).onConflictDoNothing();
  }
}
