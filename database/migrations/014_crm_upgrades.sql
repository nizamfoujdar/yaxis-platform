-- =====================================================
-- Y-AXIS Platform · Migration 014 — CRM: scoring, staff assignment,
-- activity timeline, follow-up tasks
-- psql -d yaxis_proptech -f migrations/014_crm_upgrades.sql
-- =====================================================

-- session_id links a lead back to its pre-submission browsing behaviour
-- (property_events), which lead scoring reads at query time.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS session_id TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_leads_session ON leads(session_id);
CREATE INDEX IF NOT EXISTS idx_leads_assigned ON leads(assigned_to);

CREATE TABLE IF NOT EXISTS lead_activities (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id     UUID REFERENCES leads(id) ON DELETE CASCADE,
  type        TEXT NOT NULL DEFAULT 'note' CHECK (type IN ('note', 'call', 'email', 'status_change', 'assignment', 'system')),
  body        TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_lead_activities_lead ON lead_activities(lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lead_tasks (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id       UUID REFERENCES leads(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  due_date      DATE,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  assigned_to   UUID REFERENCES users(id),
  created_at    TIMESTAMPTZ DEFAULT now(),
  completed_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_lead_tasks_due ON lead_tasks(status, due_date);
