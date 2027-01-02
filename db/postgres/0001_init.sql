-- Kuthuri MVP schema (PostgreSQL + PostGIS, production path only).
-- This file is documentation/schema for the production deployment
-- (see docker-compose.yml, which mounts it into /docker-entrypoint-initdb.d).
-- It is NOT executed by the Rust backend in this repo; local development and
-- tests use db/migrations/0001_init.sql (SQLite). See db/README.md for the
-- mapping between the two schemas.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
    id         uuid PRIMARY KEY,
    phone      text NOT NULL UNIQUE,
    name       text NOT NULL,
    verified   boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role    text NOT NULL CHECK (role IN ('customer', 'homeowner', 'admin')),
    PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS otp_codes (
    id          uuid PRIMARY KEY,
    phone       text NOT NULL,
    code_hash   text NOT NULL,
    salt        text NOT NULL,
    expires_at  timestamptz NOT NULL,
    attempts    integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    consumed_at timestamptz
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id         uuid PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS listings (
    id            uuid PRIMARY KEY,
    owner_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title         text NOT NULL,
    kind          text NOT NULL CHECK (kind IN ('rent', 'sale')),
    property_type text NOT NULL CHECK (property_type IN
        ('apartment', 'house', 'duplex', 'studio', 'room', 'land', 'commercial')),
    price_bdt     bigint NOT NULL CHECK (price_bdt > 0),
    area          text NOT NULL,
    address       text,
    beds          integer NOT NULL DEFAULT 0,
    baths         integer NOT NULL DEFAULT 0,
    size_sqft     integer,
    description   text NOT NULL DEFAULT '',
    amenities     jsonb NOT NULL DEFAULT '[]'::jsonb,
    images        jsonb NOT NULL DEFAULT '[]'::jsonb,
    location      geography(Point, 4326),
    status        text NOT NULL DEFAULT 'pending' CHECK (status IN
        ('pending', 'published', 'rejected', 'rented', 'sold', 'archived')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- GiST index for geo queries, e.g.:
--   SELECT * FROM listings
--   WHERE status = 'published'
--     AND location IS NOT NULL
--     AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius_m);
CREATE INDEX IF NOT EXISTS idx_listings_location ON listings USING GiST (location);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings (status);
CREATE INDEX IF NOT EXISTS idx_listings_kind ON listings (kind);
CREATE INDEX IF NOT EXISTS idx_listings_area_trgm ON listings USING gin (area gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_listings_price ON listings (price_bdt);

CREATE TABLE IF NOT EXISTS favorites (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    listing_id uuid NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE IF NOT EXISTS viewings (
    id           uuid PRIMARY KEY,
    listing_id   uuid NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    customer_id  uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    preferred_at timestamptz NOT NULL,
    message      text,
    status       text NOT NULL DEFAULT 'requested'
        CHECK (status IN ('requested', 'confirmed', 'completed', 'cancelled')),
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
    id          uuid PRIMARY KEY,
    listing_id  uuid NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    customer_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    owner_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (listing_id, customer_id)
);

CREATE TABLE IF NOT EXISTS messages (
    id              uuid PRIMARY KEY,
    conversation_id uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
    sender_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body            text NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_otp_codes_phone ON otp_codes (phone);
CREATE INDEX IF NOT EXISTS idx_viewings_listing ON viewings (listing_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id);
