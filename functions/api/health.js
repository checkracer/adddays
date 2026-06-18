// Public health check (no auth — listed in PUBLIC_ENDPOINTS).
export const onRequestGet = () => Response.json({ ok: true, service: 'adddays', ts: Date.now() });
