-- =====================================================
-- Y-AXIS Platform · Migration 017 — custom report definitions
-- psql -d yaxis_proptech -f migrations/017_analytics.sql
-- =====================================================

-- Conversion funnel and comparative market analysis are computed at query time
-- from existing tables (property_events, leads, projects) — no new tables needed.
-- Only the custom report builder needs persistence, for saved report definitions.

CREATE TABLE IF NOT EXISTS report_definitions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  entity      TEXT NOT NULL CHECK (entity IN ('leads', 'deals', 'projects')),
  filters     JSONB NOT NULL DEFAULT '{}',
  columns     TEXT[] NOT NULL,
  created_by  TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
