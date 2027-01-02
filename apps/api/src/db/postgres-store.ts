import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  or,
  type SQL
} from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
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
  OtpRecord,
  RefreshTokenRecord,
  Store,
  UserRecord,
  ViewingListItem,
  ViewingRecord
} from '../store.js';
import { filterOffset, isGeoFilter, type SearchFilter } from '../validation.js';
import { createPostgresPool } from './connection.js';
import { applyPostgresMigrations } from './migrate.js';
import * as schema from './schema.js';

type Database = NodePgDatabase<typeof schema>;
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
    created_at: record.created_at,
    updated_at: record.updated_at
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

/** Drizzle/node-postgres implementation of the same Store contract as memory. */
export class PostgresStore implements Store {
  private initialization: Promise<void> | undefined;

  constructor(
    private readonly db: Database,
    private readonly pool: Pool
  ) {}

  async initialize(): Promise<void> {
    this.initialization ??= (async () => {
      await applyPostgresMigrations(this.pool);
      await seedPostgres(this.db);
    })();
    return this.initialization;
  }

  private async ready(): Promise<void> {
    await this.initialize();
  }

  async close(): Promise<void> {
    await this.pool.end();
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

export async function createPostgresStore(databaseUrl: string): Promise<PostgresStore> {
  const pool = createPostgresPool(databaseUrl);
  const store = new PostgresStore(drizzle(pool, { schema }), pool);
  try {
    await store.initialize();
    return store;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
