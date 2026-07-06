// /api/scores — GET (this user's saved Longevity Scores, newest first)
//             — POST (save a new score snapshot)
// Auth: _middleware → context.data.userId.
import { awardAssessment } from '../_points.js';

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });

  const { results } = await env.DB
    .prepare('SELECT id, created_at, score, tier, age, sex, bmi, baseline_le, adjusted_le, delta_years, potential_days, report, answers FROM scores WHERE user_id = ? ORDER BY created_at ASC')
    .bind(userId).all();
  return Response.json({ scores: results || [] });
};

export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });

  let b;
  try { b = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

  // Ensure a profile row exists (FK target).
  await env.DB.prepare('INSERT OR IGNORE INTO profiles (clerk_user_id) VALUES (?)').bind(userId).run();

  const id = crypto.randomUUID();
  const num = (v) => (v === undefined || v === null || isNaN(v) ? null : Number(v));
  // `report` = full rendered-report snapshot (pillars + recommendations + LE +
  // mode) so history can re-display the exact report visually, faithful to the
  // engine version at save time. `answers` stays for re-loading / re-assessing.
  const report = b.report
    ? (typeof b.report === 'string' ? b.report : JSON.stringify(b.report)).slice(0, 12000)
    : null;
  await env.DB.prepare(
    `INSERT INTO scores (id, user_id, score, tier, age, sex, bmi, baseline_le, adjusted_le, delta_years, potential_days, answers, report)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, userId,
    num(b.score), (b.tier || null),
    num(b.age), (b.sex || null), num(b.bmi),
    num(b.baseline_le), num(b.adjusted_le), num(b.delta_years), num(b.potential_days),
    b.answers ? JSON.stringify(b.answers).slice(0, 4000) : null,
    report
  ).run();

  // AddDays Rewards: award onboard / re-assess / improvement. Best-effort —
  // never fail the save if points awarding hiccups.
  let points = null;
  try { points = await awardAssessment(env, userId, num(b.score)); } catch (e) { points = null; }

  return Response.json({ ok: true, id, points });
};

// PDPA: right to erasure — delete every saved score for this user.
export const onRequestDelete = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  await env.DB.prepare('DELETE FROM scores WHERE user_id = ?').bind(userId).run();
  // Erase the points ledger too (PDPA right to erasure covers all derived data).
  try { await env.DB.prepare('DELETE FROM points_ledger WHERE user_id = ?').bind(userId).run(); } catch (e) {}
  return Response.json({ ok: true });
};
