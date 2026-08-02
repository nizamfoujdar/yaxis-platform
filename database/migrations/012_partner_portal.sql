-- =====================================================
-- Y-AXIS Platform · Migration 012 — partner self-service portal
-- psql -d yaxis_proptech -f migrations/012_partner_portal.sql
-- =====================================================

-- links a partners row to a login-capable users row (role='channel_partner'),
-- same pattern as developers.owner_user_id and units.owner_id.
ALTER TABLE partners ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id);
