-- =====================================================
-- Y-AXIS Platform · Migration 021 — post-purchase life admin
-- psql -d yaxis_proptech -f migrations/021_post_purchase_admin.sql
-- =====================================================

-- Utility & society maintenance auto-pay — one account per (unit, utility
-- type), toggle autopay per account. Bills are posted by ops (who receive
-- the physical/portal bill on the owner's behalf) and, if autopay is on,
-- charged immediately through the billing.js scaffold; otherwise they sit
-- 'due' until the buyer pays manually.
CREATE TABLE IF NOT EXISTS utility_accounts (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id          UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  utility_type     TEXT NOT NULL CHECK (utility_type IN ('electricity', 'water', 'rwa_maintenance')),
  provider_name    TEXT,
  account_number   TEXT,
  autopay_enabled  BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ DEFAULT now(),
  UNIQUE (unit_id, utility_type)
);

CREATE TABLE IF NOT EXISTS utility_bills (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  utility_account_id  UUID NOT NULL REFERENCES utility_accounts(id) ON DELETE CASCADE,
  unit_id             UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  amount_inr          BIGINT NOT NULL CHECK (amount_inr > 0),
  due_date            DATE,
  status              TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'paid', 'failed')),
  provider            TEXT NOT NULL DEFAULT 'log',
  charged             BOOLEAN NOT NULL DEFAULT false,
  paid_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_utility_bills_unit ON utility_bills(unit_id, created_at DESC);

-- RWA/society liaison — an ongoing subscription, same status model as the
-- property health check, since it's the same "someone acts locally on your
-- behalf" shape.
CREATE TABLE IF NOT EXISTS society_liaison_subscriptions (
  unit_id       UUID PRIMARY KEY REFERENCES units(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  started_at    TIMESTAMPTZ DEFAULT now(),
  cancelled_at  TIMESTAMPTZ
);

-- Voting proxy — one row per agenda item/resolution the owner can't attend
-- to vote on in person. The buyer states their instruction; the assigned
-- liaison casts it at the meeting and records the outcome.
CREATE TABLE IF NOT EXISTS society_votes (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id             UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  agenda_title        TEXT NOT NULL,
  agenda_detail       TEXT,
  meeting_date        DATE,
  buyer_instruction   TEXT NOT NULL CHECK (buyer_instruction IN ('for', 'against', 'abstain')),
  buyer_note          TEXT,
  status              TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'voted', 'cancelled')),
  voted_by            TEXT,
  outcome_note        TEXT,
  created_at          TIMESTAMPTZ DEFAULT now(),
  updated_at          TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_society_votes_unit ON society_votes(unit_id, created_at DESC);

-- Bundled property/title insurance, offered at point of purchase (and any
-- time after). Premium is a transparent, disclosed percentage of coverage —
-- see insurance.js's PREMIUM_RATE_BPS — not a quote from a real insurer.
CREATE TABLE IF NOT EXISTS insurance_policies (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  policy_type   TEXT NOT NULL DEFAULT 'bundled' CHECK (policy_type IN ('title', 'property', 'bundled')),
  coverage_inr  BIGINT NOT NULL CHECK (coverage_inr > 0),
  premium_inr   BIGINT NOT NULL CHECK (premium_inr > 0),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired')),
  provider      TEXT NOT NULL DEFAULT 'log',
  charged       BOOLEAN NOT NULL DEFAULT false,
  start_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date      DATE,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_insurance_policies_unit ON insurance_policies(unit_id, created_at DESC);
