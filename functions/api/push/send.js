// /api/push/send — POST {action:'test'}: send a test notification to yourself.
// Auth: _middleware → context.data.userId. (Scheduled reminders use /api/push/cron.)
import { vapidConfigured, sendToUser } from '../_webpush.js';

export const onRequestPost = async ({ request, data, env }) => {
  const userId = data?.userId;
  if (!userId) return Response.json({ error: 'No user' }, { status: 401 });
  if (!vapidConfigured(env)) return Response.json({ error: 'push not configured' }, { status: 503 });
  let b; try { b = await request.json(); } catch { b = {}; }
  if (b.action === 'test') {
    const sent = await sendToUser(env, userId, {
      title: 'AddDays', body: b.body || 'การแจ้งเตือนทดสอบ ✓ ใช้งานได้แล้ว', url: '/#profile'
    });
    return Response.json({ ok: true, sent });
  }
  return Response.json({ error: 'unknown action' }, { status: 400 });
};
