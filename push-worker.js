// KOK Push Worker — Cloudflare Worker + KV
// Στήσιμο (Cloudflare dashboard, από κινητό):
//   Workers & Pages -> Create -> Worker -> όνομα: kok-push -> Deploy
//   Settings -> Bindings -> KV namespace -> μεταβλητή: PUSH_KV (δημιούργησε ένα namespace, π.χ. kok-push-kv)
//   Settings -> Variables and Secrets -> Secret: SEND_SECRET = ένα μεγάλο τυχαίο μυστικό
//   Edit code -> επικόλληση αυτού του αρχείου -> Deploy
//   ΜΙΑ ΦΟΡΑ: άνοιξε  https://kok-push.<ο-λογαριασμός-σου>.workers.dev/setup?secret=ΤΟ_SEND_SECRET
//   Έλεγχος:  https://kok-push.<...>.workers.dev/health

const CORS = {
  'Access-Control-Allow-Origin': 'https://giadokimes.github.io',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400'
};
const enc = new TextEncoder();

function b64u(bytes) {
  let s = '';
  const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
function cat(...arrs) {
  const n = arrs.reduce((s, a) => s + a.length, 0);
  const o = new Uint8Array(n);
  let p = 0;
  for (const a of arrs) { o.set(a, p); p += a.length; }
  return o;
}
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS }
  });
}
async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function hkdf(salt, ikm, info, len) {
  const prk = await hmac(salt, ikm);
  let t = new Uint8Array(0), okm = new Uint8Array(0), i = 1;
  while (okm.length < len) {
    t = await hmac(prk, cat(t, info, new Uint8Array([i])));
    okm = cat(okm, t);
    i++;
  }
  return okm.slice(0, len);
}

// ---- VAPID ----
async function getVapid(env) {
  const raw = await env.PUSH_KV.get('vapid:keys');
  return raw ? JSON.parse(raw) : null;
}
async function vapidAuth(env, audience) {
  const kp = await getVapid(env);
  if (!kp) throw new Error('VAPID not configured. Κάλεσε /setup πρώτα.');
  const priv = await crypto.subtle.importKey('jwk', kp.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64u(enc.encode(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: 'mailto:admin@kok-tsepis.app'
  })));
  const signingInput = header + '.' + payload;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(signingInput));
  return { token: signingInput + '.' + b64u(sig), publicKey: kp.publicKey };
}

// ---- Web Push encryption (RFC 8291, aes128gcm) ----
async function encryptPush(sub, payloadStr) {
  const clientPublic = unb64u(sub.keys.p256dh);
  const authSecret = unb64u(sub.keys.auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const serverKP = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKP.publicKey));
  const clientKey = await crypto.subtle.importKey('raw', clientPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clientKey }, serverKP.privateKey, 256));

  const keyInfo = cat(enc.encode('WebPush: info\0'), clientPublic, serverPublic);
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const padded = cat(enc.encode(payloadStr), new Uint8Array([2])); // delimiter, χωρίς extra padding
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, padded));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const body = cat(salt, rs, new Uint8Array([serverPublic.length]), serverPublic, ciphertext);
  return { body, salt: b64u(salt), serverPublic: b64u(serverPublic) };
}

async function sendOne(env, sub, payloadStr) {
  const { body, salt, serverPublic } = await encryptPush(sub, payloadStr);
  const audience = new URL(sub.endpoint).origin;
  const { token, publicKey } = await vapidAuth(env, audience);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      'TTL': '86400',
      'Urgency': 'normal',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'Encryption': 'salt=' + salt,
      'Crypto-Key': 'dh=' + serverPublic,
      'Authorization': 'vapid t=' + token + ', k=' + publicKey
    },
    body
  });
  return res.status;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') {
      return json({ ok: true, service: 'kok-push', vapidConfigured: Boolean(await getVapid(env)) });
    }

    // ΜΙΑ ΦΟΡΑ: δημιουργία VAPID ζεύγους (idempotent — δεν ξαναφτιάχνει αν υπάρχει)
    if (path === '/setup') {
      if (url.searchParams.get('secret') !== env.SEND_SECRET) return json({ error: 'unauthorized' }, 401);
      const existing = await getVapid(env);
      if (existing) return json({ ok: true, alreadyConfigured: true, publicKey: existing.publicKey });
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const privateJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
      const publicKey = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
      await env.PUSH_KV.put('vapid:keys', JSON.stringify({ privateJwk, publicKey }));
      return json({ ok: true, publicKey });
    }

    if (path === '/vapidPublicKey') {
      const kp = await getVapid(env);
      if (!kp) return json({ error: 'VAPID not configured' }, 500);
      return json({ publicKey: kp.publicKey });
    }

    if (path === '/subscribe' && request.method === 'POST') {
      let sub;
      try { sub = await request.json(); } catch (e) { return json({ error: 'invalid json' }, 400); }
      if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'invalid subscription' }, 400);
      if (!/^https:\/\//.test(sub.endpoint)) return json({ error: 'invalid endpoint' }, 400);
      const id = await sha256hex(sub.endpoint);
      await env.PUSH_KV.put('sub:' + id, JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, createdAt: Date.now() }));
      return json({ ok: true });
    }

    if (path === '/unsubscribe' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'invalid json' }, 400); }
      if (!body || !body.endpoint) return json({ error: 'missing endpoint' }, 400);
      await env.PUSH_KV.delete('sub:' + await sha256hex(body.endpoint));
      return json({ ok: true });
    }

    // Αποστολή — ΜΟΝΟ με το μυστικό (το καλεί το Action μετά από επαληθευμένο bump)
    if (path === '/send' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') || '';
      if (auth !== 'Bearer ' + env.SEND_SECRET) return json({ error: 'unauthorized' }, 401);
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: 'invalid json' }, 400); }
      const payload = JSON.stringify({
        title: body.title || 'ΚΟΚ Τσέπης — ενημέρωση νομοθεσίας',
        body: body.body || 'Νέα επαληθευμένη ενημέρωση ΚΟΚ.',
        url: body.url || 'https://giadokimes.github.io/KOK2025/',
        tag: body.tag || 'kok-law-update'
      });
      const cursor = url.searchParams.get('cursor') || undefined;
      const list = await env.PUSH_KV.list({ prefix: 'sub:', limit: 30, cursor });
      let sent = 0, removed = 0, failed = 0;
      for (const k of list.keys) {
        const raw = await env.PUSH_KV.get(k.name);
        if (!raw) continue;
        let sub;
        try { sub = JSON.parse(raw); } catch (e) { await env.PUSH_KV.delete(k.name); continue; }
        try {
          const status = await sendOne(env, sub, payload);
          if (status === 404 || status === 410) { await env.PUSH_KV.delete(k.name); removed++; }
          else if (status >= 200 && status < 300) sent++;
          else failed++;
        } catch (e) { failed++; }
      }
      return json({ ok: true, sent, removed, failed, cursor: list.list_complete ? null : list.cursor });
    }

    return json({ error: 'not found' }, 404);
  }
};