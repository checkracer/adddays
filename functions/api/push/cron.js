// /api/push/cron?key=... — scheduled reminder sender (PUBLIC + key-gated, so an
// external cron / Cloudflare cron-Worker can call it; Pages has no native cron).
// Sends a "time to re-assess" nudge to users whose latest assessment is >30 days
// old and who have a push subscription. Needs CRON_KEY + VAPID_* secrets.
import { vapidConfigured, sendToUser } from '../_webpush.js';

export const onRequestGet = async ({ request, env }) => {
  const url = new URL(request.url);
  if (!env.CRON_KEY || url.searchParams.get('key') !== env.CRON_KEY) {
    return Response.json({ error: 'forbidden' }, { status: 403 });
  }
  if (!vapidConfigured(env)) return Response.json({ error: 'push not configured' }, { status: 503 });

  // Users with a subscription whose newest saved score is >30 days old.
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT ps.user_id AS uid
       FROM push_subs ps
      WHERE (SELECT MAX(created_at) FROM scores s WHERE s.user_id = ps.user_id) < datetime('now','-30 days')`
  ).all();

  let sent = 0;
  for (const r of (results || [])) {
    sent += await sendToUser(env, r.uid, {
      title: 'AddDays', body: 'ถึงเวลาประเมินซ้ำแล้ว — ดูว่าคะแนนอายุยืนของคุณดีขึ้นไหม 💪', url: '/#assess'
    });
  }
  return Response.json({ ok: true, reminded: (results || []).length, sent });
};
