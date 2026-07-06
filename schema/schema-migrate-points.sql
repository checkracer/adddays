-- AddDays "Public Vitality" Phase 1 — points ledger.
-- Apply: npx wrangler d1 execute adddays_db --remote --file=schema/schema-migrate-points.sql
CREATE TABLE IF NOT EXISTS points_ledger (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  created_at  TEXT DEFAULT CURRENT_TIMESTAMP,
  action      TEXT NOT NULL,    -- onboard | reassess | improve | streak | referral
  points      INTEGER NOT NULL,
  meta        TEXT,             -- JSON, e.g. {"from":62,"to":68}
  verified    INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_points_user ON points_ledger(user_id, created_at);
