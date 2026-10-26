-- =====================================================
-- Y-AXIS Platform · Migration 020 — Propstock Rail B venue (GIFT IFSC call auctions)
-- psql -d yaxis_proptech -f migrations/020_propstock_venue.sql
--
-- Periodic call auctions with a uniform clearing price, settled as DvP per fill
-- (architecture §6.3–6.4). Requires 019. Money in minor units (cents for USD classes).
-- =====================================================

CREATE SCHEMA IF NOT EXISTS ps_venue;

-- ---------------------------------------------------------------- classes
-- Each class carries the jurisdiction pack it is governed by, how it trades, and the latest
-- NAV per unit (the auction reference price and the centre of the price band).
ALTER TABLE ps_origination.security_classes
  ADD COLUMN IF NOT EXISTS pack_id      TEXT NOT NULL DEFAULT 'india-rail-c',
  ADD COLUMN IF NOT EXISTS trading_mode TEXT NOT NULL DEFAULT 'bulletin',
  ADD COLUMN IF NOT EXISTS nav_minor    NUMERIC(38,0),
  ADD COLUMN IF NOT EXISTS nav_at       TIMESTAMPTZ;

DO $$ BEGIN
  ALTER TABLE ps_origination.security_classes
    ADD CONSTRAINT security_classes_trading_mode CHECK (trading_mode IN ('bulletin','auction'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------- ledger
-- Holds can now be settled in parts (one auction order, several fills).
ALTER TABLE ps_ledger.holds ADD COLUMN IF NOT EXISTS settled_amount NUMERIC(38,0) NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE ps_ledger.holds ADD CONSTRAINT holds_settled_within CHECK (settled_amount >= 0 AND settled_amount <= amount);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE ps_ledger.bank_movements ADD COLUMN IF NOT EXISTS ccy CHAR(3) NOT NULL DEFAULT 'INR';

-- ---------------------------------------------------------------- auctions
CREATE TABLE IF NOT EXISTS ps_venue.auctions (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  class_id               UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  auction_no             INTEGER NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'open'
                           CHECK (status IN ('open','uncrossed','settled','cancelled')),
  ccy                    CHAR(3) NOT NULL,
  reference_price_minor  NUMERIC(38,0) NOT NULL CHECK (reference_price_minor > 0),
  band_pct               INTEGER NOT NULL CHECK (band_pct BETWEEN 0 AND 100),
  pack_version           TEXT NOT NULL,
  opened_by              TEXT NOT NULL,
  opened_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  closes_at              TIMESTAMPTZ,                     -- scheduled call end (informational)
  uncrossed_at           TIMESTAMPTZ,
  clearing_price_minor   NUMERIC(38,0),
  volume                 NUMERIC(38,0),
  imbalance              NUMERIC(38,0),
  settled_at             TIMESTAMPTZ,
  UNIQUE (class_id, auction_no)
);
-- At most one auction per class is accepting orders or settling.
CREATE UNIQUE INDEX IF NOT EXISTS idx_auctions_one_active
  ON ps_venue.auctions(class_id) WHERE status IN ('open','uncrossed');

CREATE TABLE IF NOT EXISTS ps_venue.orders (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auction_id         UUID NOT NULL REFERENCES ps_venue.auctions(id),
  class_id           UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  investor_id        UUID NOT NULL REFERENCES ps_identity.investors(id),
  wallet             TEXT NOT NULL,
  side               TEXT NOT NULL CHECK (side IN ('buy','sell')),
  qty                NUMERIC(38,0) NOT NULL CHECK (qty > 0),
  limit_price_minor  NUMERIC(38,0) NOT NULL CHECK (limit_price_minor > 0),
  tif                TEXT NOT NULL DEFAULT 'AUCTION' CHECK (tif IN ('AUCTION')),
  status             TEXT NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open','cancelled','matched','filled','partially_filled','expired')),
  priority_seq       BIGINT NOT NULL,                     -- class event seq of OrderAccepted (time priority)
  filled_qty         NUMERIC(38,0) NOT NULL DEFAULT 0,    -- allocated at the uncross
  settled_qty        NUMERIC(38,0) NOT NULL DEFAULT 0,    -- delivered through DvP
  hold_id            UUID REFERENCES ps_ledger.holds(id), -- buy orders: cash reserved at entry
  idempotency_key    TEXT UNIQUE NOT NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at          TIMESTAMPTZ,
  released_at        TIMESTAMPTZ,                         -- leftover cash hold / token freeze returned
  CHECK (filled_qty <= qty AND settled_qty <= filled_qty)
);
CREATE INDEX IF NOT EXISTS idx_orders_auction ON ps_venue.orders(auction_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_investor ON ps_venue.orders(investor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ps_venue.fills (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auction_id          UUID NOT NULL REFERENCES ps_venue.auctions(id),
  class_id            UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  match_no            INTEGER NOT NULL,                   -- position in the uncross output
  buy_order_id        UUID NOT NULL REFERENCES ps_venue.orders(id),
  sell_order_id       UUID NOT NULL REFERENCES ps_venue.orders(id),
  buyer_investor_id   UUID NOT NULL REFERENCES ps_identity.investors(id),
  seller_investor_id  UUID NOT NULL REFERENCES ps_identity.investors(id),
  qty                 NUMERIC(38,0) NOT NULL CHECK (qty > 0),
  price_minor         NUMERIC(38,0) NOT NULL CHECK (price_minor > 0),
  gross_minor         NUMERIC(38,0) NOT NULL,
  fee_minor           NUMERIC(38,0) NOT NULL,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','settled','busted')),
  attempts            INTEGER NOT NULL DEFAULT 0,
  last_error          TEXT,
  tx_hash             TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at          TIMESTAMPTZ,
  UNIQUE (auction_id, match_no),
  CHECK (buyer_investor_id <> seller_investor_id)
);
CREATE INDEX IF NOT EXISTS idx_fills_orders ON ps_venue.fills(buy_order_id, sell_order_id);

-- Per-class event log: the matching engine's input commands and outputs, in order. Replaying
-- it rebuilds every auction and order state and re-derives every uncross (auction.js replay).
-- Hash-chained per class, append-only.
CREATE TABLE IF NOT EXISTS ps_venue.events (
  class_id    UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  seq         BIGINT NOT NULL,
  type        TEXT NOT NULL,
  auction_id  UUID,
  payload     JSONB NOT NULL DEFAULT '{}',
  prev_hash   TEXT NOT NULL,
  hash        TEXT NOT NULL,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, seq)
);

DROP TRIGGER IF EXISTS venue_events_append_only ON ps_venue.events;
CREATE TRIGGER venue_events_append_only BEFORE UPDATE OR DELETE ON ps_venue.events
  FOR EACH ROW EXECUTE FUNCTION ps_ledger.forbid_mutation();
