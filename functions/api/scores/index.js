// /api/scores — GET (this user's saved Longevity Scores, newest first)
//             — POST (save a new score snapshot)
// Auth: _middleware → context.data.userId.

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });

  const { results } = await env.DB
    .prepare('SELECT id, created_at, score, tier, age, sex, bmi, baseline_le, adjusted_le, delta_years, potential_days FROM scores WHERE user_id = ? ORDER BY created_at ASC')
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
  await env.DB.prepare(
    `INSERT INTO scores (id, user_id, score, tier, age, sex, bmi, baseline_le, adjusted_le, delta_years, potential_days, answers)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, userId,
    num(b.score), (b.tier || null),
    num(b.age), (b.sex || null), num(b.bmi),
    num(b.baseline_le), num(b.adjusted_le), num(b.delta_years), num(b.potential_days),
    b.answers ? JSON.stringify(b.answers).slice(0, 4000) : null
  ).run();

  return Response.json({ ok: true, id });
};
