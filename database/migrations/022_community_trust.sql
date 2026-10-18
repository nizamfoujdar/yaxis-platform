-- =====================================================
-- Y-AXIS Platform · Migration 022 — community trust signals
-- psql -d yaxis_proptech -f migrations/022_community_trust.sql
-- =====================================================

-- Preferred language for communication — captured at first contact. The
-- trust signal isn't a translated UI, it's "we'll call your family in the
-- language they're actually comfortable in."
ALTER TABLE leads ADD COLUMN IF NOT EXISTS preferred_language TEXT;

-- Peer reviews from verified buyers, segmented by city of residence — an
-- NRI in Dubai trusts a Dubai-based buyer's review more than a generic one.
-- Only unit owners can submit (see portal.js), and every review starts
-- 'pending' until admin moderates it into public view (reviews.js).
CREATE TABLE IF NOT EXISTS buyer_reviews (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id        UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  project_id     UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reviewer_name  TEXT NOT NULL,
  reviewer_city  TEXT NOT NULL,
  reviewer_country TEXT,
  rating         SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text    TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected')),
  admin_note     TEXT,
  created_at     TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_buyer_reviews_status ON buyer_reviews(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_buyer_reviews_city ON buyer_reviews(reviewer_city);
CREATE INDEX IF NOT EXISTS idx_buyer_reviews_project ON buyer_reviews(project_id);
