-- =====================================================
-- Y-AXIS Platform · Migration 007 — email lifecycle send log
-- psql -d yaxis_proptech -f migrations/007_email_lifecycle.sql
-- =====================================================

-- prevents re-sending the same sequence step to the same lead if the
-- lifecycle script is run more than once for a given day
CREATE TABLE IF NOT EXISTS email_sends (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id       UUID REFERENCES leads(id) ON DELETE CASCADE,
  sequence_step TEXT NOT NULL,
  sent_at       TIMESTAMPTZ DEFAULT now(),
  UNIQUE (lead_id, sequence_step)
);
