-- =====================================================
-- Y-AXIS Platform · Migration 024 — lead response tracking
-- psql -d yaxis_proptech -f migrations/024_lead_response.sql
-- =====================================================

-- Every new lead now gets an owner, an acknowledgement and a response
-- deadline the moment it arrives (see backend/src/lib/leadIntake.js).
-- These columns are what make "did we actually get back to them, and how
-- fast" measurable instead of something nobody can see.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS response_due_at    TIMESTAMPTZ;  -- created_at + LEAD_SLA_HOURS
ALTER TABLE leads ADD COLUMN IF NOT EXISTS first_contacted_at TIMESTAMPTZ;  -- first logged call/email or status move off 'new'
ALTER TABLE leads ADD COLUMN IF NOT EXISTS acknowledged_at    TIMESTAMPTZ;  -- when the "we've got your enquiry" email went out

-- Backfill the deadline for existing leads using the same 4h default, so the
-- leads already sitting at 'new' show as overdue — which they are. Nothing is
-- invented for first_contacted_at: we don't know when those were contacted.
UPDATE leads SET response_due_at = created_at + INTERVAL '4 hours' WHERE response_due_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_leads_response_due ON leads (status, response_due_at) WHERE first_contacted_at IS NULL;
