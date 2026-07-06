// AddDays — Strava connect + verified exercise earn.
// Inert until STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET secrets are set.
import { maybeWeeklyBonus } from './_points.js';

export function stravaCfg(env) {
  const id = env.STRAVA_CLIENT_ID, secret = env.STRAVA_CLIENT_SECRET;
  return (id && secret) ? { id, secret } : null;
}

const EX_POINTS = 20;     // points per qualifying activity
const EX_MIN_SEC = 1800;  // ≥30 min counts
const EX_WEEK_CAP = 5;    // max counted activities / week

export function authorizeUrl(env, origin, state) {
  const c = stravaCfg(env);
  const redirect = origin + '/api/strava/callback';
  return 'https://www.strava.com/oauth/authorize?client_id=' + encodeURIComponent(c.id) +
    '&redirect_uri=' + encodeURIComponent(redirect) +
    '&response_type=code&approval_prompt=auto&scope=activity:read&state=' + encodeURIComponent(state);
}

export async function exchangeCode(env, code) {
  const c = stravaCfg(env);
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: c.id, client_secret: c.secret, code, grant_type: 'authorization_code' })
  });
  if (!r.ok) throw new Error('token exchange failed');
  return r.json();
}

async function freshToken(env, row) {
  const now = Math.floor(Date.now() / 1000);
  if (row.expires_at && row.expires_at > now + 60) return row.access_token;
  const c = stravaCfg(env);
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: c.id, client_secret: c.secret, grant_type: 'refresh_token', refresh_token: row.refresh_token })
  });
  if (!r.ok) throw new Error('refresh failed');
  const t = await r.json();
  await env.DB.prepare('UPDATE strava_tokens SET access_token=?, refresh_token=?, expires_at=? WHERE user_id=?')
    .bind(t.access_token, t.refresh_token, t.expires_at, row.user_id).run();
  return t.access_token;
}

export async function statusOf(env, userId) {
  const configured = !!stravaCfg(env);
  const row = await env.DB.prepare('SELECT last_sync, connected_at FROM strava_tokens WHERE user_id=?').bind(userId).first();
  return { configured, connected: !!row, last_sync: row ? row.last_sync : null };
}

export async function syncActivities(env, userId) {
  if (!stravaCfg(env)) return { error: 'not configured' };
  const row = await env.DB.prepare('SELECT * FROM strava_tokens WHERE user_id=?').bind(userId).first();
  if (!row) return { error: 'not connected' };

  const token = await freshToken(env, row);
  const after = row.last_sync || (Math.floor(Date.now() / 1000) - 30 * 86400); // first sync: last 30 days
  const r = await fetch('https://www.strava.com/api/v3/athlete/activities?after=' + after + '&per_page=50', {
    headers: { Authorization: 'Bearer ' + token }
  });
  if (!r.ok) return { error: 'strava fetch failed' };
  const acts = await r.json();

  // weekly cap already used
  const used = Number(((await env.DB.prepare(
    "SELECT COUNT(*) AS c FROM points_ledger WHERE user_id=? AND action='exercise' AND strftime('%Y-%W',created_at)=strftime('%Y-%W','now')"
  ).bind(userId).first()) || {}).c || 0);

  let awarded = 0, counted = 0, newest = row.last_sync || 0;
  for (const a of (Array.isArray(acts) ? acts : [])) {
    const epoch = Math.floor(Date.parse(a.start_date || '') / 1000);
    if (epoch > newest) newest = epoch;
    if ((a.moving_time || 0) < EX_MIN_SEC) continue;
    if (used + counted >= EX_WEEK_CAP) continue;
    await env.DB.prepare('INSERT INTO points_ledger (id,user_id,action,points,meta) VALUES (?,?,?,?,?)')
      .bind(crypto.randomUUID(), userId, 'exercise', EX_POINTS,
        JSON.stringify({ strava: a.id, name: a.name, min: Math.round((a.moving_time || 0) / 60) })).run();
    awarded += EX_POINTS; counted += 1;
  }
  if (newest && newest !== row.last_sync) {
    await env.DB.prepare('UPDATE strava_tokens SET last_sync=? WHERE user_id=?').bind(newest, userId).run();
  }
  const wb = await maybeWeeklyBonus(env, userId);
  if (wb.bonus) awarded += wb.bonus;
  return { ok: true, counted, awarded, capReached: (used + counted) >= EX_WEEK_CAP };
}
