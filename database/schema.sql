-- =====================================================
-- Y-AXIS Proptech · PostgreSQL Schema  (v1)
-- psql -U postgres -d yaxis_proptech -f schema.sql
-- =====================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------- users (NRI buyers + admins) ----------
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email         TEXT UNIQUE NOT NULL,
  full_name     TEXT NOT NULL,
  phone         TEXT,
  country       TEXT,                          -- residence country (US, UK, AE, SG...)
  home_currency TEXT DEFAULT 'USD',
  role          TEXT NOT NULL DEFAULT 'buyer', -- buyer | admin | developer_partner
  tier          TEXT NOT NULL DEFAULT 'explorer', -- explorer | concierge | developer
  password_hash TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ---------- developer partners ----------
CREATE TABLE IF NOT EXISTS developers (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name           TEXT NOT NULL,
  rera_id        TEXT,
  track_record   JSONB DEFAULT '{}',   -- { delivered: n, delayed: n, litigation: n }
  credibility    NUMERIC(3,1),         -- 0.0 – 10.0 scorecard
  created_at     TIMESTAMPTZ DEFAULT now()
);

-- ---------- projects ----------
CREATE TABLE IF NOT EXISTS projects (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  developer_id  UUID REFERENCES developers(id),
  name          TEXT NOT NULL,
  micro_market  TEXT,                  -- Whitefield, Sarjapur, Hebbal...
  city          TEXT DEFAULT 'Bengaluru',
  rera_number   TEXT,
  rera_verified BOOLEAN DEFAULT false,
  price_min_inr BIGINT,
  price_max_inr BIGINT,
  expected_yield NUMERIC(4,2),         -- rental yield % p.a.
  possession_by DATE,
  status        TEXT DEFAULT 'active', -- active | sold_out | archived
  hero_image    TEXT,
  summary       TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_projects_market ON projects(micro_market);

-- ---------- units owned/tracked by buyers ----------
CREATE TABLE IF NOT EXISTS units (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id  UUID REFERENCES projects(id),
  owner_id    UUID REFERENCES users(id),
  unit_label  TEXT NOT NULL,           -- "B-1404"
  purchase_price_inr BIGINT,
  purchase_date DATE,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- ---------- construction progress feed ----------
CREATE TABLE IF NOT EXISTS progress_updates (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id     UUID REFERENCES units(id),
  project_id  UUID REFERENCES projects(id),
  stage       TEXT NOT NULL,           -- foundation | structure | mep | finishes
  pct         SMALLINT CHECK (pct BETWEEN 0 AND 100),
  note        TEXT,
  media       JSONB DEFAULT '[]',      -- [{type:'photo'|'drone'|'report', url, geotag, taken_at}]
  verified_by TEXT,                    -- staff member name
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_progress_unit ON progress_updates(unit_id, created_at DESC);

-- ---------- legal document vault ----------
CREATE TABLE IF NOT EXISTS documents (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id     UUID REFERENCES units(id),
  project_id  UUID REFERENCES projects(id),
  doc_type    TEXT NOT NULL,           -- title_deed | ec | sale_agreement | approval | poa | kyc
  file_url    TEXT,
  verified    BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

-- ---------- leads / enquiries ----------
CREATE TABLE IF NOT EXISTS leads (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name   TEXT NOT NULL,
  email       TEXT NOT NULL,
  phone       TEXT,
  country     TEXT,
  interest    TEXT,                    -- explorer | concierge | developer_portal
  message     TEXT,
  source      TEXT DEFAULT 'website',
  status      TEXT DEFAULT 'new',      -- new | contacted | qualified | closed
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status, created_at DESC);

-- ---------- tenancy / property management ----------
CREATE TABLE IF NOT EXISTS tenancies (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID REFERENCES units(id),
  tenant_name   TEXT,
  rent_inr      INTEGER,
  lease_start   DATE,
  lease_end     DATE,
  status        TEXT DEFAULT 'active'  -- active | notice | vacant
);

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id     UUID REFERENCES units(id),
  title       TEXT NOT NULL,
  detail      TEXT,
  status      TEXT DEFAULT 'open',     -- open | in_progress | resolved
  created_at  TIMESTAMPTZ DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

-- ---------- FX rates cache ----------
CREATE TABLE IF NOT EXISTS fx_rates (
  currency    TEXT PRIMARY KEY,        -- USD, GBP, AED, SGD, CAD, EUR
  inr_rate    NUMERIC(10,4) NOT NULL,
  fetched_at  TIMESTAMPTZ DEFAULT now()
);

-- ---------- seed: demo data ----------
INSERT INTO fx_rates (currency, inr_rate) VALUES
  ('USD', 90.20), ('GBP', 114.60), ('AED', 24.56),
  ('SGD', 66.40), ('CAD', 65.10), ('EUR', 97.80)
ON CONFLICT (currency) DO UPDATE SET inr_rate = EXCLUDED.inr_rate, fetched_at = now();

INSERT INTO developers (name, rera_id, credibility, track_record) VALUES
  ('Demo Developer A', 'PRM/KA/RERA/DEMO1', 8.6, '{"delivered": 14, "delayed": 1, "litigation": 0}')
ON CONFLICT DO NOTHING;
