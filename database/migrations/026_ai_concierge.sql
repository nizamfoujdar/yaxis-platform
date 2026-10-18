-- AI concierge on the website chat.
--
-- A conversation is either answered by the AI concierge ('ai') or by the team
-- ('human'). It moves ai -> human when the concierge hands off, when staff
-- reply (takeover), or when the AI errors; staff can hand it back. With no
-- ANTHROPIC_API_KEY configured every new conversation starts as 'human', which
-- is exactly the pre-concierge behaviour.

ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_check;
ALTER TABLE chat_messages ADD CONSTRAINT chat_messages_sender_check
  CHECK (sender IN ('visitor', 'staff', 'bot', 'ai'));

-- Per-message detail for AI replies: tools called, token usage, model.
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS meta jsonb;

ALTER TABLE chat_conversations
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'human',
  ADD COLUMN IF NOT EXISTS visitor_phone text,
  ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS page_path text,
  ADD COLUMN IF NOT EXISTS handoff_reason text,
  ADD COLUMN IF NOT EXISTS handoff_at timestamptz,
  ADD COLUMN IF NOT EXISTS staff_alerted_at timestamptz;

ALTER TABLE chat_conversations DROP CONSTRAINT IF EXISTS chat_conversations_mode_check;
ALTER TABLE chat_conversations ADD CONSTRAINT chat_conversations_mode_check
  CHECK (mode IN ('ai', 'human'));

CREATE INDEX IF NOT EXISTS idx_chat_conversations_lead ON chat_conversations (lead_id);
