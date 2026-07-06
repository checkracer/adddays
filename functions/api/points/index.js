// /api/points — GET: this user's AddDays Rewards points summary (rolling-12mo
// total + tier, lifetime, next-tier progress, recent ledger).
// Auth: _middleware → context.data.userId.
import { summarizePoints, awardCheckin } from '../_points.js';

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  try {
    return Response.json(await summarizePoints(env, userId));
  } catch (e) {
    return Response.json({ error: 'points unavailable', detail: String(e && e.message || e) }, { status: 500 });
  }
};

// POST {action:'checkin'} — daily check-in (+10, once/day).
export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  let b; try { b = await request.json(); } catch { b = {}; }
  if (b && b.action === 'checkin') {
    try {
      const r = await awardCheckin(env, userId);
      return Response.json({ ...r, summary: await summarizePoints(env, userId) });
    } catch (e) { return Response.json({ error: 'checkin failed' }, { status: 500 }); }
  }
  return Response.json({ error: 'unknown action' }, { status: 400 });
};
