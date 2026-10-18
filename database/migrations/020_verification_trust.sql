-- =====================================================
-- Y-AXIS Platform · Migration 020 — remote verification & trust
-- psql -d yaxis_proptech -f migrations/020_verification_trust.sql
-- =====================================================

-- Video/biometric KYC sessions — replaces "come to a physical KYC center"
-- with a scheduled video call (or, once a biometric-liveness provider is
-- wired in, a biometric check). Per unit, same ownership model as the rest
-- of the client portal.
CREATE TABLE IF NOT EXISTS kyc_sessions (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id        UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  method         TEXT NOT NULL DEFAULT 'video' CHECK (method IN ('video', 'biometric')),
  status         TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'scheduled', 'completed', 'verified', 'rejected')),
  preferred_note TEXT,
  scheduled_at   TIMESTAMPTZ,
  meeting_link   TEXT,
  verifier_name  TEXT,
  admin_note     TEXT,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kyc_sessions_unit ON kyc_sessions(unit_id, created_at DESC);

-- Token money held in escrow, released only when a named milestone is
-- verified — not paid to the seller/developer directly. Charging still runs
-- through the billing.js log-until-configured scaffold (see chargeEscrow),
-- same as membership payments; release/refund is always a manual admin
-- action, never automatic, even once a real gateway is wired in.
CREATE TABLE IF NOT EXISTS escrow_transactions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id      UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  amount_inr   BIGINT NOT NULL CHECK (amount_inr > 0),
  milestone    TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'released', 'refunded')),
  provider     TEXT NOT NULL DEFAULT 'log',
  charged      BOOLEAN NOT NULL DEFAULT false,
  held_at      TIMESTAMPTZ DEFAULT now(),
  released_at  TIMESTAMPTZ,
  release_note TEXT,
  created_at   TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_escrow_unit ON escrow_transactions(unit_id, created_at DESC);

-- Independent second-opinion verification requests — a buyer or prospective
-- buyer asks for a site/document/reputation check from someone with no
-- stake in the sale, unlike an on-the-ground relative who might. Public
-- lead-capture route, same shape as tour_requests, since this mostly
-- happens pre-purchase while shortlisting.
CREATE TABLE IF NOT EXISTS verification_requests (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
  lead_id         UUID REFERENCES leads(id),
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  what_to_verify  TEXT[] NOT NULL DEFAULT '{}',
  message         TEXT,
  status          TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'assigned', 'in_progress', 'completed', 'cancelled')),
  verifier_name   TEXT,
  report_url      TEXT,
  findings        TEXT,
  admin_note      TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_verification_requests_project ON verification_requests(project_id, created_at DESC);
