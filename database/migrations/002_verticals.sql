-- =====================================================
-- Y-AXIS Platform · Migration 002 — Four verticals
-- psql -d yaxis_proptech -f migrations/002_verticals.sql
-- =====================================================

-- ---------- projects: showcase engine ----------
ALTER TABLE projects ADD COLUMN IF NOT EXISTS slug TEXT UNIQUE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS presentation JSONB DEFAULT '{}';
-- presentation: { accent, tagline, angle: luxury|investment|plotted|lakefront,
--                 narrative, highlights: [], cta: { soft, medium, hard } }

CREATE TABLE IF NOT EXISTS project_media (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id  UUID REFERENCES projects(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,            -- hero | gallery | floor_plan | walkthrough | brochure
  url         TEXT NOT NULL,
  caption     TEXT,
  sort_order  SMALLINT DEFAULT 0
);

-- ---------- leads: audience + vertical tagging ----------
ALTER TABLE leads ADD COLUMN IF NOT EXISTS client_type TEXT DEFAULT 'nri';     -- resident | nri
ALTER TABLE leads ADD COLUMN IF NOT EXISTS vertical TEXT DEFAULT 'channel_partner';
-- vertical: channel_partner | services | land | jdjv

-- ---------- vertical 2: services ----------
CREATE TABLE IF NOT EXISTS services (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug        TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  audience    TEXT DEFAULT 'both',      -- resident | nri | both
  summary     TEXT,
  detail      TEXT,
  sort_order  SMALLINT DEFAULT 0,
  active      BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS service_requests (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  service_id  UUID REFERENCES services(id),
  lead_id     UUID REFERENCES leads(id),
  detail      TEXT,
  status      TEXT DEFAULT 'new',       -- new | in_progress | done
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- ---------- vertical 3: land aggregation ----------
CREATE TABLE IF NOT EXISTS landowners (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name   TEXT NOT NULL,
  email       TEXT,
  phone       TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS land_parcels (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  landowner_id  UUID REFERENCES landowners(id),
  locality      TEXT NOT NULL,          -- e.g. Devanahalli, North Bengaluru
  extent_acres  NUMERIC(8,2),
  title_status  TEXT,                   -- clear | under_verification | disputed
  expectation   TEXT,                   -- outright | jd | jv | open
  zoning        TEXT,                   -- residential | commercial | agricultural | mixed
  visibility    TEXT DEFAULT 'private', -- private | teaser  (teaser = public card, gated detail)
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_parcels_locality ON land_parcels(locality);

-- ---------- vertical 4: JD/JV facilitation ----------
CREATE TABLE IF NOT EXISTS developer_mandates (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  developer_id  UUID REFERENCES developers(id),
  requirement   TEXT NOT NULL,          -- "2+ acres, North Bengaluru, plotted dev"
  min_acres     NUMERIC(8,2),
  localities    TEXT[],
  deal_type     TEXT,                   -- jd | jv | outright
  active        BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS jv_deals (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  parcel_id     UUID REFERENCES land_parcels(id),
  developer_id  UUID REFERENCES developers(id),
  deal_type     TEXT,                   -- jd | jv
  stage         TEXT DEFAULT 'sourcing',-- sourcing | title_dd | feasibility | term_sheet | agreement
  sharing_ratio TEXT,                   -- e.g. "60:40 landowner:developer"
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deal_stage_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  deal_id     UUID REFERENCES jv_deals(id) ON DELETE CASCADE,
  from_stage  TEXT,
  to_stage    TEXT NOT NULL,
  note        TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- ---------- seed: services catalogue ----------
INSERT INTO services (slug, name, audience, summary, sort_order) VALUES
  ('buy-advisory',      'Buy & resale advisory',      'both', 'Curated shortlists, negotiation & closure support across primary and resale.', 1),
  ('rentals',           'Rentals & tenant placement', 'both', 'Verified tenants, agreements, and move-in management for your property.', 2),
  ('property-management','Property management',       'nri',  'Rent collection, maintenance, inspections — your property cared for while you are away.', 3),
  ('legal-docs',        'Legal & documentation',      'both', 'Title verification, agreements, registration, and Khata assistance.', 4),
  ('home-loans',        'Home loan assistance',       'both', 'Bank tie-ups, eligibility guidance, and NRI loan processing.', 5),
  ('valuation',         'Valuation & market opinion', 'both', 'Data-backed pricing opinions before you buy or sell.', 6),
  ('repatriation',      'NRI tax & repatriation',     'nri',  'TDS, capital gains, Form 15CA/CB guidance with partner CAs.', 7)
ON CONFLICT (slug) DO NOTHING;

-- ---------- seed: demo projects (replace with real inventory) ----------
INSERT INTO projects (slug, name, micro_market, rera_number, rera_verified, price_min_inr, price_max_inr, expected_yield, possession_by, summary, presentation, developer_id)
SELECT v.slug, v.name, v.micro_market, v.rera, true, v.pmin, v.pmax, v.yield, v.poss::date, v.summary, v.pres::jsonb, d.id
FROM (VALUES
  ('serene-lakefront-residences', 'Serene Lakefront Residences', 'Hebbal', 'PRM/KA/RERA/DEMO2', 32000000::bigint, 78000000::bigint, 3.2::numeric, '2028-06-30',
   'Ultra-premium 3 & 4 BHK residences on the Hebbal lakefront.',
   '{"accent":"#2f6f8f","angle":"luxury","tagline":"Wake up to the water","narrative":"A rare lakefront address in North Bengaluru with private decks and a 40,000 sq ft clubhouse.","highlights":["Lakefront decks","40k sq ft clubhouse","Airport in 25 min"],"cta":{"soft":"Download the lakefront living dossier","medium":"WhatsApp a lakefront specialist","hard":"Reserve a private preview"}}'),
  ('axis-park-plots', 'AXIS Park Plotted Enclave', 'Devanahalli', 'PRM/KA/RERA/DEMO3', 6500000::bigint, 21000000::bigint, 4.5::numeric, '2027-03-31',
   'RERA-approved villa plots minutes from the airport corridor.',
   '{"accent":"#7a6a2f","angle":"plotted","tagline":"Land, secured","narrative":"Clear-title villa plots in the fastest-appreciating corridor of North Bengaluru — build now or hold.","highlights":["Clear titles","Gated 40-acre enclave","STRR & airport corridor"],"cta":{"soft":"Download the plot price sheet","medium":"WhatsApp the plots desk","hard":"Block your plot online"}}'),
  ('whitefield-worklive-towers', 'Whitefield Work-Live Towers', 'Whitefield', 'PRM/KA/RERA/DEMO4', 9800000::bigint, 26500000::bigint, 5.1::numeric, '2027-12-31',
   'Investment-grade 1-3 BHK towers beside the tech corridor.',
   '{"accent":"#5b3a6e","angle":"investment","tagline":"Yield, engineered","narrative":"Compact configurations beside the Whitefield tech corridor, tuned for rental demand from day one.","highlights":["5%+ projected yield","Metro at 800 m","Managed rental desk"],"cta":{"soft":"Download the yield report","medium":"WhatsApp an investment advisor","hard":"Book a video walkthrough"}}')
) AS v(slug, name, micro_market, rera, pmin, pmax, yield, poss, summary, pres)
CROSS JOIN LATERAL (SELECT id FROM developers LIMIT 1) d
ON CONFLICT (slug) DO NOTHING;
