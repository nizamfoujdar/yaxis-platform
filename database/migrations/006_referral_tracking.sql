-- =====================================================
-- Y-AXIS Platform · Migration 006 — channel-partner referral tracking
-- psql -d yaxis_proptech -f migrations/006_referral_tracking.sql
-- =====================================================

CREATE TABLE IF NOT EXISTS partners (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          TEXT NOT NULL,
  code          TEXT UNIQUE NOT NULL,        -- short slug used in ?ref=CODE links
  contact_email TEXT,
  contact_phone TEXT,
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE leads ADD COLUMN IF NOT EXISTS referral_code TEXT;
CREATE INDEX IF NOT EXISTS idx_leads_referral_code ON leads(referral_code);
