-- AddDays "Public Vitality" Phase 2 — rewards catalog + redemptions.
-- Apply: npx wrangler d1 execute adddays_db --remote --file=schema/schema-migrate-rewards.sql
CREATE TABLE IF NOT EXISTS rewards (
  id        TEXT PRIMARY KEY,
  title     TEXT NOT NULL,
  descr     TEXT,
  cost      INTEGER NOT NULL,      -- points to redeem
  type      TEXT,                  -- credit | voucher | perk
  fund      TEXT,                  -- runshup | partner | platform
  min_tier  TEXT DEFAULT 'bronze', -- bronze | silver | gold | platinum
  stock     INTEGER DEFAULT -1,    -- -1 = unlimited
  active    INTEGER DEFAULT 1,
  seq       INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS redemptions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  reward_id  TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  cost       INTEGER,
  code       TEXT,
  status     TEXT DEFAULT 'issued' -- issued | fulfilled | cancelled
);
CREATE INDEX IF NOT EXISTS idx_redemptions_user ON redemptions(user_id, created_at);

-- Seed catalog (illustrative; tune freely). Fulfillment for runshup/partner is
-- manual/pending until the Runner Points/RunShup bridge is live.
INSERT OR IGNORE INTO rewards (id,title,descr,cost,type,fund,min_tier,stock,active,seq) VALUES
 ('rw-runshup-50','RunShup เครดิต ฿50','ใช้เป็นส่วนลดในร้าน RunShup',500,'credit','runshup','bronze',-1,1,1),
 ('rw-checkup-10','ส่วนลดค่าตรวจสุขภาพ 10%','ใช้กับแพ็กเกจตรวจสุขภาพพาร์ตเนอร์',300,'voucher','partner','bronze',-1,1,2),
 ('rw-supp-50','คูปองร้านสุขภาพ/อาหารเสริม ฿50','แลกที่ร้านพาร์ตเนอร์',400,'voucher','partner','bronze',-1,1,3),
 ('rw-runshup-100','RunShup เครดิต ฿100','ใช้เป็นส่วนลดในร้าน RunShup',950,'credit','runshup','silver',-1,1,4),
 ('rw-gold-200','สิทธิ์ Vital: คูปอง ฿200','คูปองพิเศษสำหรับสมาชิกระดับ Vital ขึ้นไป',1800,'voucher','partner','gold',-1,1,5);
