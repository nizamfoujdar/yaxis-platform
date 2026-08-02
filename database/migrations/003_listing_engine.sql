-- =====================================================
-- Y-AXIS Platform · Migration 003 — Listing engine + buyer behaviour
-- psql -d yaxis_proptech -f migrations/003_listing_engine.sql
-- =====================================================

-- ---------- projects: richer facets for filtering ----------
ALTER TABLE projects ADD COLUMN IF NOT EXISTS configs TEXT[] DEFAULT '{}';        -- e.g. {'2 BHK','3 BHK'} or {'Plot'}
ALTER TABLE projects ADD COLUMN IF NOT EXISTS area_sqft_min INTEGER;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS area_sqft_max INTEGER;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS amenities TEXT[] DEFAULT '{}';

-- ---------- buyer behaviour: anonymous session event stream ----------
CREATE TABLE IF NOT EXISTS property_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  session_id  TEXT NOT NULL,
  event_type  TEXT NOT NULL,       -- view | save | unsave | compare_add | compare_remove | contact_click | filter_applied
  meta        JSONB DEFAULT '{}',  -- e.g. {filters: {...}} for filter_applied, {cta: 'soft'} for contact_click
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_project ON property_events(project_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_session ON property_events(session_id, created_at DESC);

-- ---------- buyer behaviour: shortlist ----------
CREATE TABLE IF NOT EXISTS saved_properties (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id  TEXT NOT NULL,
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE (session_id, project_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_session ON saved_properties(session_id);

-- ---------- backfill facets on existing demo inventory ----------
UPDATE projects SET configs = '{"3 BHK","4 BHK"}', area_sqft_min = 1850, area_sqft_max = 3200,
  amenities = '{"Clubhouse","Infinity pool","Private lake deck","24x7 security","EV charging"}'
  WHERE slug = 'serene-lakefront-residences';
UPDATE projects SET configs = '{"Plot"}', area_sqft_min = 1200, area_sqft_max = 4800,
  amenities = '{"Gated enclave","Clubhouse","Landscaped park","24x7 security","Underground utilities"}'
  WHERE slug = 'axis-park-plots';
UPDATE projects SET configs = '{"1 BHK","2 BHK","3 BHK"}', area_sqft_min = 620, area_sqft_max = 1650,
  amenities = '{"Co-working lounge","Gym","Rooftop deck","24x7 security","Metro shuttle"}'
  WHERE slug = 'whitefield-worklive-towers';

-- ---------- seed: additional demo inventory for a meaningful listing engine ----------
INSERT INTO projects (slug, name, micro_market, rera_number, rera_verified, price_min_inr, price_max_inr, expected_yield, possession_by, summary, presentation, developer_id, configs, area_sqft_min, area_sqft_max, amenities)
SELECT v.slug, v.name, v.micro_market, v.rera, true, v.pmin, v.pmax, v.yield, v.poss::date, v.summary, v.pres::jsonb, d.id, v.configs::text[], v.amin, v.amax, v.amenities::text[]
FROM (VALUES
  ('sarjapur-green-terraces', 'Sarjapur Green Terraces', 'Sarjapur Road', 'PRM/KA/RERA/DEMO5', 11500000::bigint, 24000000::bigint, 4.8::numeric, '2027-09-30',
   'Mid-rise 2 & 3 BHK terraces built around a two-acre central park.',
   '{"accent":"#3f7a4f","angle":"investment","tagline":"Green, and growing","narrative":"A rental-ready address on the Sarjapur IT corridor, priced for first-time investors and end-users alike.","highlights":["Two-acre central park","IT corridor at the doorstep","Managed rental desk"],"cta":{"soft":"Download the Sarjapur price sheet","medium":"WhatsApp an investment advisor","hard":"Book a video walkthrough"}}',
   ARRAY['2 BHK','3 BHK'], 980, 1780,
   ARRAY['Central park','Clubhouse','Co-working lounge','24x7 security','Rainwater harvesting']),
  ('yelahanka-hillcrest-villas', 'Yelahanka Hillcrest Villas', 'Yelahanka', 'PRM/KA/RERA/DEMO6', 42000000::bigint, 95000000::bigint, 2.6::numeric, '2028-12-31',
   'Ultra-low-density 4 & 5 BHK villas on elevated plots north of the airport.',
   '{"accent":"#8a5a2f","angle":"luxury","tagline":"Elevation, uninterrupted","narrative":"Eighteen villas on an elevated ridge — private gardens, panoramic views, and an airport commute under twenty minutes.","highlights":["Only 18 villas","Private gardens","20 min to airport"],"cta":{"soft":"Download the villa dossier","medium":"WhatsApp a luxury specialist","hard":"Reserve a private preview"}}',
   ARRAY['4 BHK','5 BHK'], 3400, 5600,
   ARRAY['Private garden','Clubhouse','Infinity pool','24x7 security','Home automation']),
  ('electronic-city-nexus', 'Electronic City Nexus', 'Electronic City', 'PRM/KA/RERA/DEMO7', 7200000::bigint, 15800000::bigint, 5.6::numeric, '2027-03-31',
   'Compact 1 & 2 BHK towers engineered for rental yield beside the tech park cluster.',
   '{"accent":"#5b3a6e","angle":"investment","tagline":"Built for yield","narrative":"The highest projected yield in our portfolio — compact units, high rental demand, walk-to-work distance from the tech park cluster.","highlights":["5.6% projected yield","Walk to tech park","Managed rental desk"],"cta":{"soft":"Download the yield report","medium":"WhatsApp an investment advisor","hard":"Book a video walkthrough"}}',
   ARRAY['1 BHK','2 BHK'], 520, 1080,
   ARRAY['Gym','Co-working lounge','24x7 security','EV charging','Metro shuttle'])
) AS v(slug, name, micro_market, rera, pmin, pmax, yield, poss, summary, pres, configs, amin, amax, amenities)
CROSS JOIN LATERAL (SELECT id FROM developers LIMIT 1) d
ON CONFLICT (slug) DO NOTHING;
