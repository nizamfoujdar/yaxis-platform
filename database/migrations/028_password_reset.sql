-- Self-service password reset, and the ability to sign out every session.
--
-- token_version is copied into each login token; bumping it (on password
-- reset) makes every token issued before that point invalid, so a reset
-- also signs out anyone else who had the old password.
--
-- Reset tokens are stored only as SHA-256 hashes: a database leak doesn't
-- yield working reset links. Single use, 30-minute expiry (enforced in code).

ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   text NOT NULL UNIQUE,
  requested_ip text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id, created_at DESC);
