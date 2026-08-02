-- =====================================================
-- Y-AXIS Platform · Migration 011 — sale-agreement risk flag reviews
-- psql -d yaxis_proptech -f migrations/011_agreement_reviews.sql
-- =====================================================

-- Stores only a short excerpt for reference, not the full agreement text —
-- the scan runs in memory and we persist the result, not the source document.
CREATE TABLE IF NOT EXISTS sale_agreement_reviews (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID REFERENCES units(id) ON DELETE CASCADE,
  text_excerpt  TEXT,
  flags         JSONB NOT NULL DEFAULT '[]',
  flag_count    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agreement_reviews_unit ON sale_agreement_reviews(unit_id, created_at DESC);
