-- =====================================================
-- Y-AXIS Platform · Migration 023 — money movement & exit
-- psql -d yaxis_proptech -f migrations/023_money_movement_exit.sql
-- =====================================================

-- Which account funded the purchase — baked into the buying flow because it
-- determines what's actually possible on repatriation later (NRO proceeds
-- are capped and taxed differently from NRE). Set by ops at closing, or by
-- the buyer themselves if it was left blank.
ALTER TABLE units ADD COLUMN IF NOT EXISTS funding_account_type TEXT CHECK (funding_account_type IN ('NRE', 'NRO', 'Both'));

-- Self-reported repatriation transfers, run against the FEMA NRO repatriation
-- limit of USD 1,000,000 per financial year (this is the limit that actually
-- applies to an NRI repatriating property sale proceeds — not the $250,000
-- LRS limit, which applies to resident Indians remitting abroad; see
-- repatriation.js for the distinction shown to the buyer). Self-reported
-- because there's no bank integration — this is a running-total tool, not a
-- record of what a bank has actually cleared.
CREATE TABLE IF NOT EXISTS repatriation_transfers (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id        UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  amount_usd     NUMERIC(14,2) NOT NULL CHECK (amount_usd > 0),
  transfer_date  DATE NOT NULL,
  financial_year TEXT NOT NULL,
  purpose        TEXT,
  note           TEXT,
  created_at     TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_repatriation_transfers_unit ON repatriation_transfers(unit_id, financial_year);

-- Lender partner directory for the loan marketplace — admin-managed. Matching
-- against these is a transparent, rule-based score (see loanMarketplace.js),
-- same pattern as the goal-matched shortlist advisor. No live lender API —
-- this is a lead-routing tool, not loan origination.
CREATE TABLE IF NOT EXISTS lender_partners (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bank_name       TEXT NOT NULL,
  countries_served TEXT[] NOT NULL DEFAULT '{}',
  max_ltv_pct     NUMERIC(5,2) NOT NULL,
  nre_emi_debit   BOOLEAN NOT NULL DEFAULT true,
  nro_emi_debit   BOOLEAN NOT NULL DEFAULT false,
  min_loan_inr    BIGINT,
  max_loan_inr    BIGINT,
  notes           TEXT,
  active          BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- Buyer loan inquiries, routed to ops the same way a tour or verification
-- request is (a lead is created alongside it for the existing CRM pipeline).
CREATE TABLE IF NOT EXISTS loan_inquiries (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id            UUID REFERENCES leads(id),
  full_name          TEXT NOT NULL,
  email              TEXT NOT NULL,
  phone              TEXT,
  country            TEXT,
  property_value_inr BIGINT NOT NULL,
  desired_loan_inr   BIGINT NOT NULL,
  matched_lenders    TEXT[] NOT NULL DEFAULT '{}',
  status             TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  created_at         TIMESTAMPTZ DEFAULT now()
);

-- Resale marketplace — an owner lists their unit, ops moderates it into
-- public view (same pending → published gate as buyer_reviews), a
-- prospective buyer browses and enquires. The capital-gains/TDS and
-- repatriation handoff at time of sale reuses the calculator and guide
-- already built — this table just carries the listing itself.
CREATE TABLE IF NOT EXISTS resale_listings (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id         UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  asking_price_inr BIGINT NOT NULL CHECK (asking_price_inr > 0),
  reason          TEXT,
  available_from  DATE,
  description     TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'sold', 'withdrawn', 'rejected')),
  admin_note      TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resale_listings_status ON resale_listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_resale_listings_unit ON resale_listings(unit_id);

-- Public enquiries against a resale listing — mirrors tour_requests/
-- verification_requests: a lead is created alongside so it lands in the
-- existing CRM pipeline.
CREATE TABLE IF NOT EXISTS resale_enquiries (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  listing_id  UUID NOT NULL REFERENCES resale_listings(id) ON DELETE CASCADE,
  lead_id     UUID REFERENCES leads(id),
  full_name   TEXT NOT NULL,
  email       TEXT NOT NULL,
  phone       TEXT,
  message     TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resale_enquiries_listing ON resale_enquiries(listing_id);
