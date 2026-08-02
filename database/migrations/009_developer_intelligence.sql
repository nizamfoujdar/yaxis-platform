-- =====================================================
-- Y-AXIS Platform · Migration 009 — Developer Intelligence pillar
-- psql -d yaxis_proptech -f migrations/009_developer_intelligence.sql
-- =====================================================

-- links a developers row to a login-capable users row (role='developer_partner'),
-- the same way units.owner_id links a unit to a buyer.
ALTER TABLE developers ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id);

-- pre-launch inventory reserved for a channel partner, ahead of public listing.
CREATE TABLE IF NOT EXISTS partner_allocations (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
  partner_id      UUID REFERENCES partners(id) ON DELETE CASCADE,
  units_allocated INTEGER NOT NULL CHECK (units_allocated > 0),
  units_claimed   INTEGER NOT NULL DEFAULT 0 CHECK (units_claimed >= 0),
  note            TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (project_id, partner_id)
);
