-- Phase 3: promotions, payments, notifications, reviews, and offers.
-- Apply with `npm run db:migrate` from Node. The Neon HTTP Worker does not
-- execute this multi-statement file; run this migration before deploying it.

ALTER TABLE listings ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS promoted_until TEXT;

CREATE TABLE IF NOT EXISTS payments (
    id                      TEXT PRIMARY KEY,
    user_id                 TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    listing_id              TEXT NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    purpose                 TEXT NOT NULL DEFAULT 'promotion',
    amount_bdt              BIGINT NOT NULL,
    currency                TEXT NOT NULL DEFAULT 'BDT',
    status                  TEXT NOT NULL DEFAULT 'pending',
    tran_id                 TEXT NOT NULL UNIQUE,
    gateway_session_id      TEXT,
    gateway_transaction_id  TEXT,
    idempotency_key         TEXT NOT NULL UNIQUE,
    metadata_json           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at              TEXT NOT NULL,
    updated_at              TEXT NOT NULL,
    paid_at                 TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type       TEXT NOT NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    link       TEXT,
    read_at    TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    endpoint   TEXT NOT NULL,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    CONSTRAINT push_subscriptions_user_endpoint_unique UNIQUE (user_id, endpoint)
);

CREATE TABLE IF NOT EXISTS reviews (
    id          TEXT PRIMARY KEY,
    listing_id  TEXT NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL,
    comment     TEXT NOT NULL DEFAULT '',
    response    TEXT,
    response_at TEXT,
    hidden      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    CONSTRAINT reviews_listing_customer_unique UNIQUE (listing_id, customer_id)
);

CREATE TABLE IF NOT EXISTS offers (
    id                TEXT PRIMARY KEY,
    listing_id        TEXT NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    customer_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    amount_bdt        BIGINT NOT NULL,
    message           TEXT,
    status            TEXT NOT NULL DEFAULT 'pending',
    counter_amount_bdt BIGINT,
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL,
    decided_at        TEXT
);

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments (user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_listing ON reviews (listing_id);
CREATE INDEX IF NOT EXISTS idx_offers_listing ON offers (listing_id);
CREATE INDEX IF NOT EXISTS idx_offers_customer ON offers (customer_id);
