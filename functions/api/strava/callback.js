// /api/strava/callback — Strava OAuth redirect lands here (NO Clerk JWT — must be
// in _middleware PUBLIC_ENDPOINTS). Identifies the user via the `state` we stored,
// exchanges the code, saves tokens, and bounces back to the app.
import { exchangeCode } from '../_strava.js';

export const onRequestGet = async ({ request, env }) => {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const back = (ok) => Response.redirect(url.origin + '/app.html?strava=' + (ok ? 'connected' : 'error'), 302);

  if (!code || !state) return back(false);
  const st = await env.DB.prepare('SELECT user_id FROM oauth_state WHERE state=? AND provider=?').bind(state, 'strava').first();
  if (!st) return back(false);
  await env.DB.prepare('DELETE FROM oauth_state WHERE state=?').bind(state).run();

  try {
    const t = await exchangeCode(env, code);
    const athleteId = t.athlete && t.athlete.id ? String(t.athlete.id) : null;
    await env.DB.prepare(
      `INSERT INTO strava_tokens (user_id, athlete_id, access_token, refresh_token, expires_at, last_sync)
       VALUES (?, ?, ?, ?, ?, NULL)
       ON CONFLICT(user_id) DO UPDATE SET athlete_id=excluded.athlete_id, access_token=excluded.access_token,
         refresh_token=excluded.refresh_token, expires_at=excluded.expires_at`
    ).bind(st.user_id, athleteId, t.access_token, t.refresh_token, t.expires_at).run();
    return back(true);
  } catch (e) {
    return back(false);
  }
};
