-- =====================================================
-- Y-AXIS Platform · Migration 013 — Concierge tier billing (scaffold)
-- psql -d yaxis_proptech -f migrations/013_billing.sql
-- =====================================================

-- No live payment provider is wired yet — see backend/src/lib/billing.js.
-- Rows here are created even in "log-only" mode so admin has real visibility
-- into who has requested Concierge membership.
CREATE TABLE IF NOT EXISTS subscriptions (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID REFERENCES users(id) ON DELETE CASCADE,
  tier          TEXT NOT NULL DEFAULT 'concierge',
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  amount_inr    INTEGER NOT NULL,
  provider      TEXT NOT NULL DEFAULT 'log',
  started_at    TIMESTAMPTZ DEFAULT now(),
  renews_at     TIMESTAMPTZ,
  cancelled_at  TIMESTAMPTZ,
  UNIQUE (user_id, tier)
);
