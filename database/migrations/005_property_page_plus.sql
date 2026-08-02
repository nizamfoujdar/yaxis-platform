-- =====================================================
-- Y-AXIS Platform · Migration 005 — property-page features
-- (developer/brand filter, featured listings, location intelligence,
--  tour scheduling) — inspired by yaxisventures.in's property pages
-- psql -d yaxis_proptech -f migrations/005_property_page_plus.sql
-- =====================================================

ALTER TABLE projects ADD COLUMN IF NOT EXISTS featured BOOLEAN DEFAULT false;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS nearby JSONB DEFAULT '{}';
-- nearby: { transit: [{label,time}], corporate: [{label,time}], social: [{label,time}] }

-- ---------- more developer brands, so "developer" is a real filter ----------
INSERT INTO developers (name, credibility, track_record)
SELECT * FROM (VALUES
  ('Prestige Estates Projects Ltd.', 9.4::numeric, '{"delivered": 62, "delayed": 2, "litigation": 0}'::jsonb),
  ('Sobha Ltd', 8.9::numeric, '{"delivered": 48, "delayed": 3, "litigation": 1}'::jsonb),
  ('Godrej Properties', 9.1::numeric, '{"delivered": 55, "delayed": 1, "litigation": 0}'::jsonb)
) AS v(name, credibility, track_record)
WHERE NOT EXISTS (SELECT 1 FROM developers d WHERE d.name = v.name);

UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Prestige Estates Projects Ltd.'), featured = true
  WHERE slug = 'serene-lakefront-residences';
UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Sobha Ltd')
  WHERE slug = 'axis-park-plots';
UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Godrej Properties'), featured = true
  WHERE slug = 'whitefield-worklive-towers';
UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Prestige Estates Projects Ltd.')
  WHERE slug = 'sarjapur-green-terraces';
UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Sobha Ltd')
  WHERE slug = 'yelahanka-hillcrest-villas';
UPDATE projects SET developer_id = (SELECT id FROM developers WHERE name = 'Godrej Properties')
  WHERE slug = 'electronic-city-nexus';

-- ---------- location intelligence (Y-AXIS estimates, for buyer orientation) ----------
UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"25 min"},{"label":"Outer Ring Road","time":"5 min"}],
  "corporate": [{"label":"Manyata Tech Park","time":"10 min"},{"label":"Embassy Golf Links","time":"18 min"}],
  "social": [{"label":"Columbia Asia Hospital","time":"8 min"},{"label":"Vidyashilp Academy","time":"12 min"}]
}'::jsonb WHERE slug = 'serene-lakefront-residences';

UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"15 min"},{"label":"STRR corridor","time":"5 min"}],
  "corporate": [{"label":"Manyata Tech Park","time":"35 min"},{"label":"Aerospace Park","time":"20 min"}],
  "social": [{"label":"Akash Hospital","time":"20 min"},{"label":"Canadian International School","time":"15 min"}]
}'::jsonb WHERE slug = 'axis-park-plots';

UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"45 min"},{"label":"Whitefield Metro","time":"8 min"}],
  "corporate": [{"label":"ITPL / Whitefield Tech Park","time":"10 min"},{"label":"Prestige Tech Park","time":"20 min"}],
  "social": [{"label":"Columbia Asia Whitefield","time":"10 min"},{"label":"Vydehi School","time":"12 min"}]
}'::jsonb WHERE slug = 'whitefield-worklive-towers';

UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"60 min"},{"label":"Silk Board Junction","time":"25 min"}],
  "corporate": [{"label":"Sarjapur IT Corridor","time":"10 min"},{"label":"Electronic City","time":"30 min"}],
  "social": [{"label":"Cloudnine Hospital","time":"15 min"},{"label":"Greenwood High School","time":"10 min"}]
}'::jsonb WHERE slug = 'sarjapur-green-terraces';

UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"20 min"},{"label":"Outer Ring Road","time":"15 min"}],
  "corporate": [{"label":"Manyata Tech Park","time":"15 min"},{"label":"Esteem Mall business hub","time":"10 min"}],
  "social": [{"label":"Aster CMI Hospital","time":"15 min"},{"label":"Vidyanikethan School","time":"8 min"}]
}'::jsonb WHERE slug = 'yelahanka-hillcrest-villas';

UPDATE projects SET nearby = '{
  "transit": [{"label":"Kempegowda Intl. Airport","time":"75 min"},{"label":"Silk Board Junction","time":"20 min"}],
  "corporate": [{"label":"Electronic City Phase 1 & 2","time":"5 min"},{"label":"Infosys campus","time":"7 min"}],
  "social": [{"label":"Narayana Hrudayalaya","time":"10 min"},{"label":"Delhi Public School","time":"12 min"}]
}'::jsonb WHERE slug = 'electronic-city-nexus';

-- ---------- tour scheduling ----------
CREATE TABLE IF NOT EXISTS tour_requests (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id      UUID REFERENCES projects(id) ON DELETE CASCADE,
  lead_id         UUID REFERENCES leads(id),
  tour_type       TEXT NOT NULL DEFAULT 'in_person',  -- in_person | video_chat
  preferred_date  DATE,
  preferred_time  TEXT,
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL,
  phone           TEXT,
  role            TEXT,                                -- buyer | investor | nri | agent | other
  status          TEXT DEFAULT 'requested',             -- requested | confirmed | completed | cancelled
  created_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tours_project ON tour_requests(project_id, created_at DESC);
