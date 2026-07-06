// AddDays Rewards — points engine helpers (shared, not a route).
// Phase 1: earn on assessment (onboard / re-assess / improvement). Verified-only
// by design — every entry here comes from a server-confirmed action, never raw
// client input. Tiers computed from a rolling 12-month window (resets yearly);
// lifetime sum shown for recognition.

// AddDays-native tier ladder (its own brand names, not generic metals).
export const TIERS = [
  { key: 'bronze',   label: { th: 'Spark',   en: 'Spark' },   min: 0,    color: '#f59e0b' },
  { key: 'silver',   label: { th: 'Glow',    en: 'Glow' },    min: 1500, color: '#14b8a6' },
  { key: 'gold',     label: { th: 'Vital',   en: 'Vital' },   min: 4000, color: '#0d9488' },
  { key: 'platinum', label: { th: 'Radiant', en: 'Radiant' }, min: 8000, color: '#7c3aed' }
];

export function tierFor(points) {
  let t = TIERS[0];
  for (const x of TIERS) if (points >= x.min) t = x;
  return t;
}
export function nextTierFor(points) {
  for (const x of TIERS) if (points < x.min) return x;
  return null; // already top tier
}

function tsMs(s) {
  const t = Date.parse(String(s || '').replace(' ', 'T') + 'Z');
  return isNaN(t) ? Date.now() : t;
}

// Award points for a just-saved assessment. Call AFTER the new score row is
// inserted (so OFFSET 1 yields the previous score). Returns the awarded items.
export async function awardAssessment(env, userId, newScore) {
  const items = [];
  const onb = await env.DB.prepare("SELECT 1 FROM points_ledger WHERE user_id=? AND action='onboard' LIMIT 1").bind(userId).first();

  if (!onb) {
    items.push({ action: 'onboard', points: 200, meta: null });
  } else {
    // Re-assess is rewardable at most once per 7 days (anti-spam).
    const last = await env.DB.prepare(
      "SELECT created_at FROM points_ledger WHERE user_id=? AND action IN ('onboard','reassess') ORDER BY created_at DESC LIMIT 1"
    ).bind(userId).first();
    const recent = last && (Date.now() - tsMs(last.created_at)) < 7 * 86400000;
    if (!recent) {
      items.push({ action: 'reassess', points: 100, meta: null });
      // Improvement bonus vs the previous saved score.
      const prev = await env.DB.prepare(
        'SELECT score FROM scores WHERE user_id=? ORDER BY created_at DESC LIMIT 1 OFFSET 1'
      ).bind(userId).first();
      if (prev && newScore != null && Number(newScore) > Number(prev.score)) {
        items.push({ action: 'improve', points: 50, meta: JSON.stringify({ from: Number(prev.score), to: Number(newScore) }) });
      }
    }
  }

  for (const a of items) {
    await env.DB.prepare('INSERT INTO points_ledger (id,user_id,action,points,meta) VALUES (?,?,?,?,?)')
      .bind(crypto.randomUUID(), userId, a.action, a.points, a.meta).run();
  }
  const wb = await maybeWeeklyBonus(env, userId);
  if (wb.bonus) items.push({ action: 'weekbonus', points: wb.bonus });
  return { awarded: items.reduce((s, a) => s + a.points, 0), items: items.map(a => ({ action: a.action, points: a.points })), weeklyMet: wb.bonus > 0 };
}

export const TIER_RANK = { bronze: 0, silver: 1, gold: 2, platinum: 3 };

// Summary for the dashboard. TIER is driven by EARNED points in a rolling 12-mo
// window (spending never lowers your status). BALANCE is the net (earned −
// redeemed) and is what you can spend.
export async function summarizePoints(env, userId) {
  const roll = await env.DB.prepare(
    "SELECT COALESCE(SUM(points),0) AS p FROM points_ledger WHERE user_id=? AND points>0 AND created_at >= datetime('now','-365 days')"
  ).bind(userId).first();
  const life = await env.DB.prepare('SELECT COALESCE(SUM(points),0) AS p FROM points_ledger WHERE user_id=? AND points>0').bind(userId).first();
  const net = await env.DB.prepare('SELECT COALESCE(SUM(points),0) AS p FROM points_ledger WHERE user_id=?').bind(userId).first();
  const led = await env.DB.prepare(
    'SELECT created_at, action, points, meta FROM points_ledger WHERE user_id=? ORDER BY created_at DESC LIMIT 12'
  ).bind(userId).all();

  const points = Number((roll && roll.p) || 0);
  const lifetime = Number((life && life.p) || 0);
  const balance = Number((net && net.p) || 0);
  const tier = tierFor(points);
  const next = nextTierFor(points);

  // Action counts (for badges) + weekly goal progress.
  const cnt = async (a) => Number(((await env.DB.prepare("SELECT COUNT(*) AS c FROM points_ledger WHERE user_id=? AND action=?").bind(userId, a).first()) || {}).c || 0);
  const counts = { reassess: await cnt('reassess'), checkin: await cnt('checkin'), improve: await cnt('improve'), redeem: await cnt('redeem') };
  const weekEarned = await weekEarnedOf(env, userId);

  return {
    points, lifetime, balance,
    tier: { key: tier.key, label: tier.label, color: tier.color, min: tier.min },
    next: next ? { key: next.key, label: next.label, color: next.color, min: next.min, toNext: next.min - points } : null,
    counts,
    week: { target: WEEK_TARGET, earned: weekEarned, met: weekEarned >= WEEK_TARGET },
    ledger: (led.results || [])
  };
}

// ----- Weekly goal / challenge -----
export const WEEK_TARGET = 150; // points/week to hit the weekly goal (tunable)

async function weekEarnedOf(env, userId) {
  const r = await env.DB.prepare(
    "SELECT COALESCE(SUM(points),0) AS p FROM points_ledger WHERE user_id=? AND points>0 AND action!='weekbonus' AND strftime('%Y-%W',created_at)=strftime('%Y-%W','now')"
  ).bind(userId).first();
  return Number((r && r.p) || 0);
}

// Award the weekly-goal bonus (+50) once per ISO week when the target is hit.
export async function maybeWeeklyBonus(env, userId) {
  const earned = await weekEarnedOf(env, userId);
  if (earned < WEEK_TARGET) return { met: false, bonus: 0 };
  const has = await env.DB.prepare(
    "SELECT 1 FROM points_ledger WHERE user_id=? AND action='weekbonus' AND strftime('%Y-%W',created_at)=strftime('%Y-%W','now') LIMIT 1"
  ).bind(userId).first();
  if (has) return { met: true, bonus: 0 };
  await env.DB.prepare('INSERT INTO points_ledger (id,user_id,action,points,meta) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(), userId, 'weekbonus', 50, null).run();
  return { met: true, bonus: 50 };
}

// Daily check-in — +10, at most once per calendar day (UTC). Verified by server
// timestamp (no client input). Drives the daily-return habit.
export async function awardCheckin(env, userId) {
  const last = await env.DB.prepare(
    "SELECT created_at FROM points_ledger WHERE user_id=? AND action='checkin' ORDER BY created_at DESC LIMIT 1"
  ).bind(userId).first();
  if (last) {
    const lastDay = String(last.created_at || '').slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (lastDay === today) return { awarded: 0, already: true };
  }
  await env.DB.prepare('INSERT INTO points_ledger (id,user_id,action,points,meta) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(), userId, 'checkin', 10, null).run();
  const wb = await maybeWeeklyBonus(env, userId);
  return { awarded: 10 + (wb.bonus || 0), already: false, weeklyMet: wb.bonus > 0 };
}

// Rewards catalog + this user's balance/tier + their redemptions.
export async function listRewards(env, userId) {
  const sum = await summarizePoints(env, userId);
  const cat = await env.DB.prepare('SELECT id,title,descr,cost,type,fund,min_tier,stock FROM rewards WHERE active=1 ORDER BY seq, cost').all();
  const red = await env.DB.prepare(
    'SELECT id,reward_id,created_at,cost,code,status FROM redemptions WHERE user_id=? ORDER BY created_at DESC LIMIT 20'
  ).bind(userId).all();
  return {
    balance: sum.balance, tier: sum.tier, points: sum.points,
    rewards: cat.results || [],
    redemptions: red.results || []
  };
}

// Redeem a reward: validate tier + balance + stock, deduct via a negative ledger
// entry, record the redemption with a code. Returns the issued code.
export async function redeemReward(env, userId, rewardId) {
  const rw = await env.DB.prepare('SELECT * FROM rewards WHERE id=? AND active=1').bind(String(rewardId || '')).first();
  if (!rw) return { error: 'reward not found' };

  const sum = await summarizePoints(env, userId);
  if ((TIER_RANK[sum.tier.key] || 0) < (TIER_RANK[rw.min_tier] || 0)) return { error: 'tier too low', need: rw.min_tier };
  if (sum.balance < rw.cost) return { error: 'not enough points', need: rw.cost, have: sum.balance };
  if (rw.stock === 0) return { error: 'out of stock' };

  // Deduct (negative ledger entry) then record the redemption.
  await env.DB.prepare('INSERT INTO points_ledger (id,user_id,action,points,meta) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(), userId, 'redeem', -Math.abs(rw.cost), JSON.stringify({ reward: rw.id, title: rw.title })).run();

  const code = 'AD-' + Math.abs(rw.cost) + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const rid = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO redemptions (id,user_id,reward_id,cost,code,status) VALUES (?,?,?,?,?,?)')
    .bind(rid, userId, rw.id, rw.cost, code, 'issued').run();
  if (rw.stock > 0) await env.DB.prepare('UPDATE rewards SET stock=stock-1 WHERE id=?').bind(rw.id).run();

  return { ok: true, code, title: rw.title, cost: rw.cost, balance: sum.balance - rw.cost };
}
