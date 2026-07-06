// /api/rewards — GET: catalog + this user's balance/tier + redemptions.
//              — POST {action:'redeem', reward_id}: spend points for a reward.
// Auth: _middleware → context.data.userId.
import { listRewards, redeemReward } from '../_points.js';

export const onRequestGet = async ({ data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  try {
    return Response.json(await listRewards(env, userId));
  } catch (e) {
    return Response.json({ error: 'rewards unavailable', detail: String(e && e.message || e) }, { status: 500 });
  }
};

export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  let b; try { b = await request.json(); } catch { b = {}; }
  if (b && b.action === 'redeem' && b.reward_id) {
    try {
      const r = await redeemReward(env, userId, b.reward_id);
      const code = r && r.error ? 400 : 200;
      return Response.json(r, { status: r && r.error ? code : 200 });
    } catch (e) { return Response.json({ error: 'redeem failed' }, { status: 500 }); }
  }
  return Response.json({ error: 'unknown action' }, { status: 400 });
};
