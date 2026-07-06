-- AddDays Phase 2c — Strava connect (wearable earn) + Web Push subscriptions.
-- Apply: npx wrangler d1 execute adddays_db --remote --file=schema/schema-migrate-connect.sql
CREATE TABLE IF NOT EXISTS strava_tokens (
  user_id      TEXT PRIMARY KEY,
  athlete_id   TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expires_at   INTEGER,   -- epoch seconds
  last_sync    INTEGER,   -- epoch seconds of newest counted activity
  connected_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS oauth_state (
  state      TEXT PRIMARY KEY,
  user_id    TEXT,
  provider   TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS push_subs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT,
  endpoint   TEXT,
  p256dh     TEXT,
  auth       TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subs(user_id);
CREATE INDEX IF NOT EXISTS idx_pushsub_ep ON push_subs(endpoint);
