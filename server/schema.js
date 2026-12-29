/**
 * Glimpse's tables. Every statement is idempotent, so the schema is applied on first
 * use by each server instance (see ensureSchema in db.js).
 *
 * - users: accounts and role ('member', 'admin', or 'demo' for one-tap sandboxes)
 * - sessions: SHA-256 hashes of sign-in tokens (the token itself is never stored)
 * - auth_attempts: sign-in, sign-up and demo attempts per IP, for the rate limit
 * - scans: each account's saved scans: the AI result JSON and an optional small thumbnail
 * - analyze_calls: one row per hosted AI scan attempt, for the daily limits and the owner view
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin', 'demo')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  ip TEXT NOT NULL,
  action TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_attempts_ip_idx ON auth_attempts (ip, action, at);
CREATE INDEX IF NOT EXISTS auth_attempts_at_idx ON auth_attempts (at);

CREATE TABLE IF NOT EXISTS scans (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('receipt', 'menu', 'plant')),
  title TEXT NOT NULL,
  result JSONB NOT NULL,
  thumb TEXT,
  sample TEXT,
  follow_ups JSONB NOT NULL DEFAULT '[]',
  created_at BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  search TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS scans_user_created_idx ON scans (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS analyze_calls (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  ip_hash TEXT NOT NULL,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('pending', 'ok', 'refused', 'failed', 'limit')),
  scope TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analyze_calls_day_idx ON analyze_calls (day, outcome);
`;

module.exports = { SCHEMA };
