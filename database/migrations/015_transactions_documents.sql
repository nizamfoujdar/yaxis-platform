-- =====================================================
-- Y-AXIS Platform · Migration 015 — transactions & documents:
-- e-signature scaffold, document versioning, contract generation,
-- offer/negotiation tracking, commission calculation
-- psql -d yaxis_proptech -f migrations/015_transactions_documents.sql
-- =====================================================

-- ---------- document versioning ----------
ALTER TABLE documents ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS previous_version_id UUID REFERENCES documents(id);

-- ---------- e-signature (non-binding scaffold — see backend/src/lib/esign.js) ----------
-- No real e-signature provider (DocuSign, Aadhaar eSign, Adobe Sign) is wired
-- up. Every signature captured here is a recorded intent, not a legally
-- binding execution, until a real provider is connected.
CREATE TABLE IF NOT EXISTS signature_requests (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id   UUID REFERENCES documents(id) ON DELETE CASCADE,
  unit_id       UUID REFERENCES units(id) ON DELETE CASCADE,
  signer_name   TEXT NOT NULL,
  signer_email  TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'signed', 'declined', 'voided')),
  provider      TEXT NOT NULL DEFAULT 'none',
  signed_at     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_signature_requests_doc ON signature_requests(document_id);

-- ---------- auto-generated contracts ----------
CREATE TABLE IF NOT EXISTS generated_contracts (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  unit_id       UUID REFERENCES units(id) ON DELETE CASCADE,
  template_key  TEXT NOT NULL,
  content       TEXT NOT NULL,
  generated_by  TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_generated_contracts_unit ON generated_contracts(unit_id, created_at DESC);

-- ---------- offer / negotiation tracking ----------
CREATE TABLE IF NOT EXISTS offers (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id     UUID REFERENCES leads(id) ON DELETE CASCADE,
  project_id  UUID REFERENCES projects(id),
  round       INTEGER NOT NULL DEFAULT 1,
  party       TEXT NOT NULL CHECK (party IN ('buyer', 'seller')),
  price_inr   BIGINT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'countered', 'accepted', 'rejected', 'withdrawn')),
  note        TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_offers_lead ON offers(lead_id, round);

-- ---------- commission calculation & payout ----------
CREATE TABLE IF NOT EXISTS commissions (
  id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  partner_id             UUID REFERENCES partners(id) ON DELETE CASCADE,
  unit_id                UUID REFERENCES units(id) ON DELETE CASCADE,
  sale_price_inr         BIGINT NOT NULL,
  commission_rate_pct    NUMERIC(5,2) NOT NULL,
  commission_amount_inr  BIGINT NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid')),
  note                   TEXT,
  created_at             TIMESTAMPTZ DEFAULT now(),
  paid_at                TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_commissions_partner ON commissions(partner_id, created_at DESC);
