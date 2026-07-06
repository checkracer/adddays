// AddDays — Web Push sender (RFC 8291 aes128gcm + RFC 8292 VAPID), zero-dep,
// pure Web Crypto. Inert until VAPID_PRIVATE / VAPID_PUBLIC are set.
// NOTE: implemented carefully but verify end-to-end once keys + a real
// subscription exist (encryption is unforgiving of subtle byte bugs).

const enc = new TextEncoder();
function b64urlToBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64url(b) {
  let s = ''; const a = new Uint8Array(b);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function concat(...arrs) {
  let len = 0; for (const a of arrs) len += a.length;
  const out = new Uint8Array(len); let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8);
  return new Uint8Array(bits);
}

export function vapidConfigured(env) { return !!(env.VAPID_PRIVATE && env.VAPID_PUBLIC); }

async function vapidJwt(env, audience) {
  const pub = b64urlToBytes(env.VAPID_PUBLIC); // 0x04 || X(32) || Y(32)
  const jwk = {
    kty: 'EC', crv: 'P-256',
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: env.VAPID_PRIVATE
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = bytesToB64url(enc.encode(JSON.stringify({
    aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:privacy@adddays.com'
  })));
  const signingInput = header + '.' + payload;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(signingInput));
  return signingInput + '.' + bytesToB64url(new Uint8Array(sig));
}

// Encrypt payload for a subscription per RFC 8291 (aes128gcm).
async function encryptPayload(sub, plaintext) {
  const uaPub = b64urlToBytes(sub.p256dh);   // 65 bytes
  const authSecret = b64urlToBytes(sub.auth); // 16 bytes

  const asKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', asKeys.publicKey)); // 65
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKeys.privateKey, 256));

  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPub, asPubRaw);
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const record = concat(enc.encode(plaintext), new Uint8Array([0x02])); // single final record
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, record));

  const rs = new Uint8Array([0, 0, 0x10, 0]); // record size 4096
  const header = concat(salt, rs, new Uint8Array([asPubRaw.length]), asPubRaw);
  return concat(header, ct);
}

// Send one notification. Returns the HTTP status (404/410 = expired → caller deletes).
export async function sendPush(env, sub, payloadObj) {
  const endpoint = sub.endpoint;
  const audience = new URL(endpoint).origin;
  const body = await encryptPayload(sub, JSON.stringify(payloadObj || {}));
  const jwt = await vapidJwt(env, audience);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'TTL': '86400',
      'Authorization': 'vapid t=' + jwt + ', k=' + env.VAPID_PUBLIC
    },
    body
  });
  return res.status;
}

// Send to every subscription of one user (cleans up expired ones).
export async function sendToUser(env, userId, payloadObj) {
  const { results } = await env.DB.prepare('SELECT endpoint,p256dh,auth FROM push_subs WHERE user_id=?').bind(userId).all();
  let sent = 0;
  for (const s of (results || [])) {
    try {
      const code = await sendPush(env, s, payloadObj);
      if (code === 404 || code === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(s.endpoint).run();
      else if (code >= 200 && code < 300) sent++;
    } catch (e) { /* skip */ }
  }
  return sent;
}
