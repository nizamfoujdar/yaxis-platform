-- =====================================================
-- Y-AXIS Platform · Migration 025 — scheduled jobs
-- psql -d yaxis_proptech -f migrations/025_scheduled_jobs.sql
-- =====================================================

-- One row per scheduled-job run (see backend/src/lib/scheduler.js). The
-- nurture sequence and other background work previously depended on a cron
-- line nobody had set up — it had sent 0 emails ever, and nobody could tell.
-- This table is how Admin → Security → Scheduled jobs shows what ran, when,
-- and whether it worked.
CREATE TABLE IF NOT EXISTS job_runs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job         TEXT NOT NULL,
  trigger     TEXT NOT NULL DEFAULT 'schedule' CHECK (trigger IN ('schedule', 'manual')),
  status      TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'ok', 'error', 'skipped')),
  detail      TEXT,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_job_runs_job_started ON job_runs (job, started_at DESC);

-- Set once when an overdue lead is escalated to admins, so the 15-minute
-- sweep never alerts about the same lead twice.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;

-- send-lifecycle-emails used ON CONFLICT DO NOTHING, but with no unique
-- constraint there was never a conflict to catch — two overlapping runs could
-- send the same step to the same lead twice. This makes that guard real.
CREATE UNIQUE INDEX IF NOT EXISTS uq_email_sends_lead_step ON email_sends (lead_id, sequence_step);
