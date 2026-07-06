// AddDays — Cloudflare Pages Functions middleware
// CORS + Clerk (Runner ID) JWT verification using the Web Crypto API.
//
// IMPORTANT — do not replace this with `@clerk/backend`. That SDK throws
// "Invalid URL" inside Cloudflare Workers. This zero-dependency verifier
// fetches the JWKS from the token issuer (clerk.runnerid.run) and verifies
// the RS256 signature — no secret key required.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

// Endpoints that don't require auth.
const PUBLIC_ENDPOINTS = ['/api/health', '/api/strava/callback', '/api/push/cron'];

// In-memory JWKS cache (per worker instance — refreshes on cold start)
let jwksCache = null;
let jwksCacheUrl = null;

export const onRequest = async (context) => {
  const { request, next, data } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return next();

  const isPublic = PUBLIC_ENDPOINTS.some((p) => url.pathname.startsWith(p));
  if (isPublic) return withCors(await next());

  try {
    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return jsonError(401, 'Missing Bearer token');
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return jsonError(401, 'Empty token');

    const payload = await verifyClerkJwt(token);
    if (!payload?.sub) return jsonError(401, 'Invalid token payload (no sub)');

    data.userId = payload.sub;
    data.claims = payload;

    return withCors(await next());
  } catch (e) {
    return jsonError(401, 'Auth error: ' + (e?.message || String(e)));
  }
};

async function verifyClerkJwt(token) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed JWT');
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(b64UrlDecodeText(headerB64));
  const payload = JSON.parse(b64UrlDecodeText(payloadB64));

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && now > payload.exp + 60) throw new Error('Token expired');
  if (payload.nbf && now < payload.nbf - 60) throw new Error('Token not yet valid');

  const issuer = payload.iss;
  if (!issuer) throw new Error('No issuer in token');
  const jwksUrl = issuer.replace(/\/$/, '') + '/.well-known/jwks.json';

  if (!jwksCache || jwksCacheUrl !== jwksUrl) {
    const res = await fetch(jwksUrl);
    if (!res.ok) throw new Error('Failed to fetch JWKS: ' + res.status);
    jwksCache = await res.json();
    jwksCacheUrl = jwksUrl;
  }

  const jwk = jwksCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('No matching JWK for kid: ' + header.kid);

  const cryptoKey = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const signature = b64UrlDecodeBytes(signatureB64);
  const signed = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signed);
  if (!valid) throw new Error('Invalid JWT signature');
  return payload;
}

function b64UrlDecodeText(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '=');
  return atob(s);
}
function b64UrlDecodeBytes(b64) {
  const text = b64UrlDecodeText(b64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}
function jsonError(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}
function withCors(response) {
  const h = new Headers(response.headers);
  Object.entries(CORS_HEADERS).forEach(([k, v]) => h.set(k, v));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: h });
}
