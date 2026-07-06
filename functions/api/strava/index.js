// /api/strava — GET: connection status · POST {action:'connect'|'sync'}.
// Auth: _middleware → context.data.userId.
import { stravaCfg, authorizeUrl, statusOf, syncActivities } from '../_strava.js';

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  return Response.json(await statusOf(env, userId));
};

export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  let b; try { b = await request.json(); } catch { b = {}; }

  if (b.action === 'connect') {
    if (!stravaCfg(env)) return Response.json({ error: 'not configured' }, { status: 503 });
    const state = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO oauth_state (state,user_id,provider) VALUES (?,?,?)').bind(state, userId, 'strava').run();
    const origin = new URL(request.url).origin;
    return Response.json({ url: authorizeUrl(env, origin, state) });
  }
  if (b.action === 'sync') {
    return Response.json(await syncActivities(env, userId));
  }
  return Response.json({ error: 'unknown action' }, { status: 400 });
};
