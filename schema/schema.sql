-- AddDays — Cloudflare D1 schema
-- Apply: npx wrangler d1 execute adddays_db --remote --file=schema/schema.sql

-- One row per Clerk (Runner ID) user.
CREATE TABLE IF NOT EXISTS profiles (
  clerk_user_id TEXT PRIMARY KEY,
  email         TEXT,
  display_name  TEXT,
  created_at    TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at    TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Saved Longevity Score snapshots — the longitudinal history.
CREATE TABLE IF NOT EXISTS scores (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  created_at     TEXT DEFAULT CURRENT_TIMESTAMP,
  score          INTEGER,
  tier           TEXT,
  age            INTEGER,
  sex            TEXT,
  bmi            REAL,
  baseline_le    REAL,
  adjusted_le    REAL,
  delta_years    REAL,
  potential_days INTEGER,
  answers        TEXT,          -- JSON of the raw answers (to re-load / re-assess)
  report         TEXT,          -- JSON snapshot of the full rendered report (pillars + recs + LE + mode)
  FOREIGN KEY (user_id) REFERENCES profiles(clerk_user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id, created_at);
