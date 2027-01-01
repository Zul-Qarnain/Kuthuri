/**
 * Drizzle Postgres schema for Neon/Supabase.
 *
 * The zero-setup development repository is InMemoryStore (src/store.ts). This
 * schema and src/db/migrations/0001_init.sql define the Postgres repository
 * contract so a persistent implementation can be added without changing the HTTP
 * contract. Timestamps remain RFC3339 text to preserve the wire format.
 */

import {
  boolean,
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  uniqueIndex
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  phone: text('phone').notNull().unique(),
  name: text('name').notNull(),
  verified: boolean('verified').notNull().default(false),
  created_at: text('created_at').notNull()
});

export const userRoles = pgTable(
  'user_roles',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull()
  },
  (table) => [primaryKey({ columns: [table.user_id, table.role] })]
);

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: text('id').primaryKey(),
    phone: text('phone').notNull(),
    code_hash: text('code_hash').notNull(),
    salt: text('salt').notNull(),
    expires_at: text('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    created_at: text('created_at').notNull(),
    consumed_at: text('consumed_at')
  },
  (table) => [index('idx_otp_codes_phone').on(table.phone)]
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token_hash: text('token_hash').notNull(),
    expires_at: text('expires_at').notNull(),
    revoked_at: text('revoked_at'),
    created_at: text('created_at').notNull()
  },
  (table) => [index('idx_refresh_tokens_user').on(table.user_id)]
);

export const listings = pgTable(
  'listings',
  {
    id: text('id').primaryKey(),
    owner_id: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind').notNull(),
    property_type: text('property_type').notNull(),
    // BIGINT is required because the API permits prices above 2^31.
    price_bdt: bigint('price_bdt', { mode: 'number' }).notNull(),
    area: text('area').notNull(),
    address: text('address'),
    beds: integer('beds').notNull().default(0),
    baths: integer('baths').notNull().default(0),
    size_sqft: integer('size_sqft'),
    description: text('description').notNull().default(''),
    amenities_json: jsonb('amenities_json').$type<string[]>().notNull().default([]),
    images_json: jsonb('images_json').$type<string[]>().notNull().default([]),
    lat: real('lat'),
    lng: real('lng'),
    status: text('status').notNull().default('pending'),
    created_at: text('created_at').notNull(),
    updated_at: text('updated_at').notNull()
  },
  (table) => [
    index('idx_listings_status').on(table.status),
    index('idx_listings_kind').on(table.kind),
    index('idx_listings_area').on(table.area),
    index('idx_listings_price').on(table.price_bdt),
    index('idx_listings_owner').on(table.owner_id)
  ]
);

export const favorites = pgTable(
  'favorites',
  {
    user_id: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listing_id: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    created_at: text('created_at').notNull()
  },
  (table) => [primaryKey({ columns: [table.user_id, table.listing_id] })]
);

export const viewings = pgTable(
  'viewings',
  {
    id: text('id').primaryKey(),
    listing_id: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    customer_id: text('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    preferred_at: text('preferred_at').notNull(),
    message: text('message'),
    status: text('status').notNull().default('requested'),
    created_at: text('created_at').notNull()
  },
  (table) => [
    index('idx_viewings_listing').on(table.listing_id),
    index('idx_viewings_customer').on(table.customer_id)
  ]
);

export const conversations = pgTable(
  'conversations',
  {
    id: text('id').primaryKey(),
    listing_id: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    customer_id: text('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    owner_id: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    created_at: text('created_at').notNull()
  },
  (table) => [uniqueIndex('conversations_listing_customer_unique').on(table.listing_id, table.customer_id)]
);

export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversation_id: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    sender_id: text('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    created_at: text('created_at').notNull()
  },
  (table) => [index('idx_messages_conversation').on(table.conversation_id)]
);
