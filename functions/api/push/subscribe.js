// /api/push/subscribe — POST: store a Web Push subscription for this user.
//                      — DELETE: remove this user's subscription(s).
// Auth: _middleware → context.data.userId.
export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  let b; try { b = await request.json(); } catch { b = {}; }
  const sub = b.subscription || b;
  if (!sub || !sub.endpoint) return Response.json({ error: 'no subscription' }, { status: 400 });
  const keys = sub.keys || {};
  // dedupe by endpoint (a device re-subscribing replaces its old row)
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(sub.endpoint).run();
  await env.DB.prepare('INSERT INTO push_subs (id,user_id,endpoint,p256dh,auth) VALUES (?,?,?,?,?)')
    .bind(crypto.randomUUID(), userId, sub.endpoint, keys.p256dh || '', keys.auth || '').run();
  return Response.json({ ok: true });
};

export const onRequestDelete = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  await env.DB.prepare('DELETE FROM push_subs WHERE user_id=?').bind(userId).run();
  return Response.json({ ok: true });
};
