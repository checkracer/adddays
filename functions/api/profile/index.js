// /api/profile — GET (read, auto-create) / PUT (update whitelisted fields).
// Auth: _middleware verifies the Runner ID JWT → context.data.userId.

const ALLOWED_FIELDS = ['email', 'display_name'];

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });

  const { results } = await env.DB
    .prepare('SELECT * FROM profiles WHERE clerk_user_id = ?').bind(userId).all();

  if (!results || results.length === 0) {
    await env.DB.prepare('INSERT INTO profiles (clerk_user_id) VALUES (?)').bind(userId).run();
    return Response.json({ clerk_user_id: userId, created_at: new Date().toISOString() });
  }
  return Response.json(results[0]);
};

export const onRequestPut = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const updates = {};
  for (const k of ALLOWED_FIELDS) if (body[k] !== undefined) updates[k] = body[k];
  if (Object.keys(updates).length === 0) return Response.json({ error: 'No valid fields' }, { status: 400 });

  await env.DB.prepare('INSERT OR IGNORE INTO profiles (clerk_user_id) VALUES (?)').bind(userId).run();

  const fields = Object.keys(updates);
  const setSql = fields.map((f) => `${f} = ?`).join(', ');
  const values = fields.map((f) => updates[f]);
  values.push(new Date().toISOString(), userId);
  await env.DB.prepare(`UPDATE profiles SET ${setSql}, updated_at = ? WHERE clerk_user_id = ?`).bind(...values).run();

  const { results } = await env.DB.prepare('SELECT * FROM profiles WHERE clerk_user_id = ?').bind(userId).all();
  return Response.json(results[0]);
};
