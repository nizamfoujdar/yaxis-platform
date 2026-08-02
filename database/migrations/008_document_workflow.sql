-- =====================================================
-- Y-AXIS Platform · Migration 008 — KYC/PoA document workflow tracker
-- psql -d yaxis_proptech -f migrations/008_document_workflow.sql
-- =====================================================

ALTER TABLE documents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'submitted'
  CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected'));
ALTER TABLE documents ADD COLUMN IF NOT EXISTS reviewer_note TEXT;

-- backfill: anything already marked verified counts as approved
UPDATE documents SET status = 'approved' WHERE verified = true AND status = 'submitted';
