-- =====================================================
-- Y-AXIS Platform · Migration 019 — Propstock Rail C pilot
-- psql -d yaxis_proptech -f migrations/019_propstock.sql
--
-- Tokenisation, issuance, ledger and servicing for the private-SPV rail.
-- See docs/architecture/PROPSTOCK_ARCHITECTURE.md §8 for the design.
-- Money is stored in minor units (paise) as NUMERIC(38,0); token units are whole numbers.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS ps_identity;
CREATE SCHEMA IF NOT EXISTS ps_origination;
CREATE SCHEMA IF NOT EXISTS ps_registry;
CREATE SCHEMA IF NOT EXISTS ps_ledger;
CREATE SCHEMA IF NOT EXISTS ps_corpact;
CREATE SCHEMA IF NOT EXISTS ps_compliance;

-- ---------------------------------------------------------------- identity
CREATE TABLE IF NOT EXISTS ps_identity.investors (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID UNIQUE NOT NULL REFERENCES users(id),
  investor_type   TEXT NOT NULL DEFAULT 'individual' CHECK (investor_type IN ('individual','huf','company','trust')),
  residency       CHAR(2) NOT NULL,                      -- ISO-3166 alpha-2
  fema_status     TEXT NOT NULL CHECK (fema_status IN ('resident','nri','oci','foreign')),
  category        TEXT NOT NULL DEFAULT 'retail' CHECK (category IN ('retail','accredited','institutional')),
  kyc_status      TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending','submitted','approved','rejected')),
  kyc_expires_at  TIMESTAMPTZ,
  pan_last4       TEXT,
  risk_rating     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ps_identity.kyc_cases (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  investor_id   UUID NOT NULL REFERENCES ps_identity.investors(id),
  provider      TEXT NOT NULL,                           -- 'simulated' until a real provider is wired
  documents     JSONB NOT NULL DEFAULT '[]',             -- document types and hashes only, never raw files
  status        TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','rejected')),
  reviewer      TEXT,
  decision_note TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_kyc_cases_status ON ps_identity.kyc_cases(status, created_at);

CREATE TABLE IF NOT EXISTS ps_identity.wallets (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  investor_id         UUID NOT NULL REFERENCES ps_identity.investors(id),
  address             TEXT UNIQUE NOT NULL,
  hd_index            INTEGER UNIQUE NOT NULL,
  custody             TEXT NOT NULL DEFAULT 'platform_custodial',
  onchain_registered  BOOLEAN NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallets_investor ON ps_identity.wallets(investor_id);

-- ---------------------------------------------------------------- origination
CREATE TABLE IF NOT EXISTS ps_origination.assets (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id     UUID REFERENCES projects(id),
  name           TEXT NOT NULL,
  city           TEXT,
  spv_name       TEXT NOT NULL,
  spv_cin        TEXT,
  rail           TEXT NOT NULL CHECK (rail IN ('A_SM_REIT','B_IFSC','C_PRIVATE')),
  asset_stage    TEXT NOT NULL CHECK (asset_stage IN ('completed_leased','completed_vacant','under_construction')),
  gate_level     SMALLINT NOT NULL DEFAULT -1,           -- highest gate passed (0..7)
  status         TEXT NOT NULL DEFAULT 'screening',
  dataroom_root  TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT rail_a_completed CHECK (rail <> 'A_SM_REIT' OR asset_stage = 'completed_leased')
);

CREATE TABLE IF NOT EXISTS ps_origination.dd_items (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id       UUID NOT NULL REFERENCES ps_origination.assets(id) ON DELETE CASCADE,
  workstream     TEXT NOT NULL,
  item           TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','waived')),
  evidence_hash  TEXT,
  signed_by      TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (asset_id, workstream, item)
);

CREATE TABLE IF NOT EXISTS ps_origination.gates (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id      UUID NOT NULL REFERENCES ps_origination.assets(id) ON DELETE CASCADE,
  gate          SMALLINT NOT NULL CHECK (gate BETWEEN 0 AND 7),
  approved_by   TEXT NOT NULL,
  note          TEXT,
  evidence_seq  BIGINT,
  approved_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (asset_id, gate)
);

CREATE TABLE IF NOT EXISTS ps_origination.security_classes (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id            UUID NOT NULL REFERENCES ps_origination.assets(id),
  symbol              TEXT UNIQUE NOT NULL,
  name                TEXT NOT NULL,
  total_units         NUMERIC(38,0) NOT NULL CHECK (total_units > 0),
  unit_price_minor    NUMERIC(38,0) NOT NULL CHECK (unit_price_minor > 0),
  ccy                 CHAR(3) NOT NULL DEFAULT 'INR',
  max_holders         INTEGER NOT NULL DEFAULT 200,
  max_units_per_holder NUMERIC(38,0) NOT NULL,
  lockup_days         INTEGER NOT NULL DEFAULT 365,
  document_hash       TEXT,
  legal_terms_version TEXT,
  token_address       TEXT UNIQUE,
  compliance_address  TEXT,
  modules             JSONB NOT NULL DEFAULT '{}',
  deploy_block        BIGINT,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','deployed','closed')),
  trading_frozen      BOOLEAN NOT NULL DEFAULT false,
  freeze_reason       TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deployed_at         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ps_origination.offerings (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  class_id           UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','closed','allocated','cancelled')),
  units_offered      NUMERIC(38,0) NOT NULL CHECK (units_offered > 0),
  unit_price_minor   NUMERIC(38,0) NOT NULL CHECK (unit_price_minor > 0),
  min_units          NUMERIC(38,0) NOT NULL DEFAULT 1,
  max_units_per_investor NUMERIC(38,0) NOT NULL,
  allocation_rule    TEXT NOT NULL DEFAULT 'pro_rata' CHECK (allocation_rule IN ('pro_rata','fcfs')),
  opens_at           TIMESTAMPTZ,
  closes_at          TIMESTAMPTZ,
  closed_at          TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ps_origination.subscriptions (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  offering_id      UUID NOT NULL REFERENCES ps_origination.offerings(id),
  investor_id      UUID NOT NULL REFERENCES ps_identity.investors(id),
  units_requested  NUMERIC(38,0) NOT NULL CHECK (units_requested > 0),
  units_allocated  NUMERIC(38,0) NOT NULL DEFAULT 0,
  amount_minor     NUMERIC(38,0) NOT NULL,
  hold_id          UUID,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','allocated','refunded','cancelled')),
  idempotency_key  TEXT UNIQUE NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_offering ON ps_origination.subscriptions(offering_id, created_at);

-- ---------------------------------------------------------------- registry
CREATE TABLE IF NOT EXISTS ps_registry.lots (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  investor_id     UUID NOT NULL REFERENCES ps_identity.investors(id),
  class_id        UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  wallet          TEXT NOT NULL,
  qty             NUMERIC(38,0) NOT NULL CHECK (qty >= 0),
  original_qty    NUMERIC(38,0) NOT NULL,
  cost_minor      NUMERIC(38,0) NOT NULL,
  funding_source  TEXT NOT NULL CHECK (funding_source IN ('nre','nro','resident','foreign_remit')),
  acquired_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  lockup_until    TIMESTAMPTZ,
  source_type     TEXT NOT NULL CHECK (source_type IN ('allocation','trade')),
  source_ref      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lots_holder ON ps_registry.lots(investor_id, class_id, acquired_at);

CREATE TABLE IF NOT EXISTS ps_registry.holdings_projection (
  class_id       UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  wallet         TEXT NOT NULL,
  balance        NUMERIC(38,0) NOT NULL DEFAULT 0,
  updated_block  BIGINT NOT NULL,
  PRIMARY KEY (class_id, wallet)
);

CREATE TABLE IF NOT EXISTS ps_registry.transfer_events (
  class_id      UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  block_number  BIGINT NOT NULL,
  log_index     INTEGER NOT NULL,
  tx_hash       TEXT NOT NULL,
  from_wallet   TEXT NOT NULL,
  to_wallet     TEXT NOT NULL,
  amount        NUMERIC(38,0) NOT NULL,
  PRIMARY KEY (class_id, block_number, log_index)
);

CREATE TABLE IF NOT EXISTS ps_registry.indexer_cursor (
  class_id    UUID PRIMARY KEY REFERENCES ps_origination.security_classes(id),
  last_block  BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS ps_registry.chain_txs (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_ref  TEXT UNIQUE NOT NULL,                    -- idempotency: one chain effect per business event
  kind          TEXT NOT NULL,
  target        TEXT,
  tx_hash       TEXT,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','failed')),
  block_number  BIGINT,
  error         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ps_registry.recon_runs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  class_id    UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  ok          BOOLEAN NOT NULL,
  checked     INTEGER NOT NULL,
  mismatches  JSONB NOT NULL DEFAULT '[]',
  run_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- ledger
-- Double-entry. Postings are signed (debit +, credit -) and every entry sums to zero per
-- currency. accounts.balance is kept on the account's normal side, so investor cash
-- (a liability) shows as a positive amount owed to the investor.
CREATE TABLE IF NOT EXISTS ps_ledger.accounts (
  id              TEXT PRIMARY KEY,                      -- e.g. investor:<uuid>:cash:available
  type            TEXT NOT NULL CHECK (type IN ('asset','liability','revenue','expense','equity')),
  normal_side     TEXT NOT NULL CHECK (normal_side IN ('debit','credit')),
  ccy             CHAR(3) NOT NULL DEFAULT 'INR',
  balance         NUMERIC(38,0) NOT NULL DEFAULT 0,
  allow_negative  BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT balance_non_negative CHECK (allow_negative OR balance >= 0)
);

CREATE TABLE IF NOT EXISTS ps_ledger.journal_entries (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind             TEXT NOT NULL,
  ref_type         TEXT,
  ref_id           TEXT,
  memo             TEXT,
  idempotency_key  TEXT UNIQUE NOT NULL,
  posted_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ps_ledger.postings (
  entry_id    UUID NOT NULL REFERENCES ps_ledger.journal_entries(id),
  account_id  TEXT NOT NULL REFERENCES ps_ledger.accounts(id),
  amount      NUMERIC(38,0) NOT NULL CHECK (amount <> 0),
  ccy         CHAR(3) NOT NULL DEFAULT 'INR',
  PRIMARY KEY (entry_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_postings_account ON ps_ledger.postings(account_id);

CREATE TABLE IF NOT EXISTS ps_ledger.holds (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  investor_id  UUID NOT NULL REFERENCES ps_identity.investors(id),
  amount       NUMERIC(38,0) NOT NULL CHECK (amount > 0),
  ccy          CHAR(3) NOT NULL DEFAULT 'INR',
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','settled','released')),
  ref_type     TEXT NOT NULL,
  ref_id       TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at    TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ps_ledger.bank_movements (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  investor_id  UUID NOT NULL REFERENCES ps_identity.investors(id),
  direction    TEXT NOT NULL CHECK (direction IN ('in','out')),
  amount       NUMERIC(38,0) NOT NULL CHECK (amount > 0),
  funding_source TEXT NOT NULL CHECK (funding_source IN ('nre','nro','resident','foreign_remit')),
  bank_ref     TEXT UNIQUE NOT NULL,
  provider     TEXT NOT NULL,
  entry_id     UUID REFERENCES ps_ledger.journal_entries(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Postings and journal entries are append-only.
CREATE OR REPLACE FUNCTION ps_ledger.forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ps_ledger.% is append-only', TG_TABLE_NAME;
END $$;

DROP TRIGGER IF EXISTS postings_append_only ON ps_ledger.postings;
CREATE TRIGGER postings_append_only BEFORE UPDATE OR DELETE ON ps_ledger.postings
  FOR EACH ROW EXECUTE FUNCTION ps_ledger.forbid_mutation();
DROP TRIGGER IF EXISTS journal_append_only ON ps_ledger.journal_entries;
CREATE TRIGGER journal_append_only BEFORE UPDATE OR DELETE ON ps_ledger.journal_entries
  FOR EACH ROW EXECUTE FUNCTION ps_ledger.forbid_mutation();

-- Every entry must balance per currency, checked at commit.
CREATE OR REPLACE FUNCTION ps_ledger.check_entry_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad RECORD;
BEGIN
  SELECT ccy, SUM(amount) AS s INTO bad FROM ps_ledger.postings
   WHERE entry_id = NEW.entry_id GROUP BY ccy HAVING SUM(amount) <> 0 LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'journal entry % does not balance in % (off by %)', NEW.entry_id, bad.ccy, bad.s;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS postings_balanced ON ps_ledger.postings;
CREATE CONSTRAINT TRIGGER postings_balanced AFTER INSERT ON ps_ledger.postings
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ps_ledger.check_entry_balanced();

-- ---------------------------------------------------------------- corporate actions
CREATE TABLE IF NOT EXISTS ps_corpact.distributions (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  class_id      UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  period_label  TEXT NOT NULL,
  gross_minor   NUMERIC(38,0) NOT NULL CHECK (gross_minor > 0),
  record_block  BIGINT,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','paid','cancelled')),
  approved_by   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at       TIMESTAMPTZ,
  UNIQUE (class_id, period_label)
);

CREATE TABLE IF NOT EXISTS ps_corpact.entitlements (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  distribution_id  UUID NOT NULL REFERENCES ps_corpact.distributions(id),
  investor_id      UUID NOT NULL REFERENCES ps_identity.investors(id),
  units            NUMERIC(38,0) NOT NULL,
  gross_minor      NUMERIC(38,0) NOT NULL,
  tds_rate_bps     INTEGER NOT NULL,
  tds_minor        NUMERIC(38,0) NOT NULL,
  net_minor        NUMERIC(38,0) NOT NULL,
  residency        TEXT NOT NULL,
  UNIQUE (distribution_id, investor_id)
);

CREATE TABLE IF NOT EXISTS ps_corpact.listings (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  class_id            UUID NOT NULL REFERENCES ps_origination.security_classes(id),
  seller_investor_id  UUID NOT NULL REFERENCES ps_identity.investors(id),
  seller_wallet       TEXT NOT NULL,
  units               NUMERIC(38,0) NOT NULL CHECK (units > 0),
  price_minor         NUMERIC(38,0) NOT NULL CHECK (price_minor > 0),   -- per unit
  status              TEXT NOT NULL DEFAULT 'rofr' CHECK (status IN ('rofr','open','settling','filled','cancelled')),
  rofr_ends_at        TIMESTAMPTZ NOT NULL,
  buyer_investor_id   UUID REFERENCES ps_identity.investors(id),
  failure_reason      TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  filled_at           TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_listings_class ON ps_corpact.listings(class_id, status);

-- ---------------------------------------------------------------- compliance + evidence
CREATE TABLE IF NOT EXISTS ps_compliance.policy_decisions (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  action        TEXT NOT NULL,
  subject       TEXT NOT NULL,
  decision      TEXT NOT NULL CHECK (decision IN ('allow','deny')),
  reasons       JSONB NOT NULL DEFAULT '[]',
  pack_id       TEXT NOT NULL,
  pack_version  TEXT NOT NULL,
  context       JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_policy_decisions_subject ON ps_compliance.policy_decisions(subject, created_at DESC);

-- Hash-chained evidence log: hash = sha256(prev_hash || canonical payload).
CREATE TABLE IF NOT EXISTS ps_compliance.evidence (
  seq        BIGSERIAL PRIMARY KEY,
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  subject    TEXT NOT NULL,
  payload    JSONB NOT NULL DEFAULT '{}',
  prev_hash  TEXT NOT NULL,
  hash       TEXT UNIQUE NOT NULL,
  at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS evidence_append_only ON ps_compliance.evidence;
CREATE TRIGGER evidence_append_only BEFORE UPDATE OR DELETE ON ps_compliance.evidence
  FOR EACH ROW EXECUTE FUNCTION ps_ledger.forbid_mutation();

CREATE TABLE IF NOT EXISTS ps_compliance.anchors (
  period       INTEGER PRIMARY KEY,                     -- YYYYMMDD
  root         TEXT NOT NULL,
  first_seq    BIGINT NOT NULL,
  last_seq     BIGINT NOT NULL,
  entry_count  INTEGER NOT NULL,
  tx_hash      TEXT,
  anchored_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
