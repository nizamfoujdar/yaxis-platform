-- =====================================================
-- Y-AXIS Platform · Migration 018 — 2FA + admin action audit log
-- psql -d yaxis_proptech -f migrations/018_access_security.sql
-- =====================================================

-- ---------- two-factor authentication (TOTP) ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_backup_codes TEXT[] NOT NULL DEFAULT '{}'; -- bcrypt-hashed, single-use

-- ---------- admin/staff action audit log ----------
-- Populated centrally by middleware/auditLog.js for every mutating request made
-- by an authenticated admin or staff user — no per-route instrumentation needed.
CREATE TABLE IF NOT EXISTS audit_log (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_email   TEXT NOT NULL,
  actor_name    TEXT,
  actor_role    TEXT NOT NULL,
  method        TEXT NOT NULL,
  path          TEXT NOT NULL,
  status_code   INTEGER NOT NULL,
  meta          JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor ON audit_log(actor_email, created_at DESC);
