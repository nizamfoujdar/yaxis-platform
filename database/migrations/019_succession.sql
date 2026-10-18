-- =====================================================
-- Y-AXIS Platform · Migration 019 — succession: nominees + will status
-- psql -d yaxis_proptech -f migrations/019_succession.sql
-- =====================================================

-- Nominees a buyer registers against an owned unit — the blind spot most
-- NRI buyers never address until it's a real legal problem for the family.
CREATE TABLE IF NOT EXISTS unit_nominees (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  full_name     TEXT NOT NULL,
  relationship  TEXT NOT NULL,
  share_pct     NUMERIC(5,2),
  contact_email TEXT,
  contact_phone TEXT,
  note          TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_unit_nominees_unit ON unit_nominees(unit_id);

-- One row per unit tracking whether a will covering the property has been
-- registered, and where — self-reported by the buyer, visible to admin for
-- Concierge-tier follow-up.
CREATE TABLE IF NOT EXISTS unit_succession (
  unit_id           UUID PRIMARY KEY REFERENCES units(id) ON DELETE CASCADE,
  will_registered   BOOLEAN NOT NULL DEFAULT false,
  registration_note TEXT,
  updated_at        TIMESTAMPTZ DEFAULT now()
);
