-- =====================================================
-- Y-AXIS Platform · Migration 010 — Post-Purchase Concierge: health-check
-- subscriptions and resale/repatriation assistance
-- psql -d yaxis_proptech -f migrations/010_concierge_lifecycle.sql
-- =====================================================

-- ---------- annual physical property health-check ----------
CREATE TABLE IF NOT EXISTS property_health_subscriptions (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID REFERENCES units(id) ON DELETE CASCADE UNIQUE,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  started_at    TIMESTAMPTZ DEFAULT now(),
  cancelled_at  TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS health_check_visits (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id         UUID REFERENCES units(id) ON DELETE CASCADE,
  scheduled_date  DATE,
  status          TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  findings        TEXT,
  report_url      TEXT,
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_health_visits_unit ON health_check_visits(unit_id, scheduled_date DESC);

-- ---------- resale & repatriation assistance ----------
CREATE TABLE IF NOT EXISTS exit_requests (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id           UUID REFERENCES units(id) ON DELETE CASCADE,
  request_type      TEXT NOT NULL CHECK (request_type IN ('resale', 'repatriation')),
  status            TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'in_progress', 'completed', 'cancelled')),
  detail            TEXT,
  target_price_inr  BIGINT,
  admin_note        TEXT,
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exit_requests_unit ON exit_requests(unit_id, created_at DESC);
