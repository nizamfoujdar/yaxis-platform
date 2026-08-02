-- =====================================================
-- Y-AXIS Platform · Migration 016 — Marketing: live chat, landing
-- page builder, social post scaffold
-- psql -d yaxis_proptech -f migrations/016_marketing_tools.sql
-- =====================================================

-- ---------- live chat ----------
CREATE TABLE IF NOT EXISTS chat_conversations (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id     TEXT NOT NULL,
  visitor_name   TEXT,
  visitor_email  TEXT,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at     TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_session ON chat_conversations(session_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id  UUID REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender           TEXT NOT NULL CHECK (sender IN ('visitor', 'staff', 'bot')),
  body             TEXT NOT NULL,
  staff_name       TEXT,
  created_at       TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conv ON chat_messages(conversation_id, created_at);

-- ---------- landing page builder (templated, not drag-and-drop) ----------
CREATE TABLE IF NOT EXISTS landing_pages (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug              TEXT UNIQUE NOT NULL,
  headline          TEXT NOT NULL,
  subheadline       TEXT,
  hero_image_url    TEXT,
  body              TEXT,
  cta_label         TEXT DEFAULT 'Request a call',
  default_interest  TEXT DEFAULT 'explorer',
  referral_code     TEXT,
  active            BOOLEAN DEFAULT true,
  view_count        INTEGER NOT NULL DEFAULT 0,
  created_by        TEXT,
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- ---------- social post scaffold ----------
-- No real platform API (Twitter/X, LinkedIn, Meta) is wired up — see
-- backend/src/lib/socialPost.js. Posts are drafted and reviewed here; queued
-- for real publishing once credentials are added.
CREATE TABLE IF NOT EXISTS social_posts (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  platforms           TEXT[] NOT NULL,
  body                TEXT NOT NULL,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted')),
  source              TEXT DEFAULT 'manual',
  related_project_id  UUID REFERENCES projects(id),
  posted_at           TIMESTAMPTZ,
  created_by          TEXT,
  created_at          TIMESTAMPTZ DEFAULT now()
);
