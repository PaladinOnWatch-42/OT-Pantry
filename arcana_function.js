// Pages Function: POST /api/h. Checks a plausible answer path and, only if it is right, returns
// the key that decrypts plates.bin. Everything else gets the same empty answer, so a wrong guess
// and a throttled one look identical to the page (no acknowledgement).
//
// Secrets (Pages project secrets, never in a repo):
//   AR_K  64 hex chars: the reward key
//   AR_V  64 hex chars: HMAC-SHA256(AR_K, answer), the verifier
// Durable Object binding RL (class RL in the ot-arcana-rl Worker, see arcana_rl_worker.js) for the
// throttle: per-IP and global, per hour. Without the binding the function does not throttle.
const PER_IP = 20, GLOBAL = 600, WINDOW = 3600000;   // attempts per hour
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16));
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const none = () => new Response('{}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function hit(ns, name, cap, win) {
  const r = await ns.get(ns.idFromName(name)).fetch('https://rl/', { method: 'POST', body: JSON.stringify({ cap, win }) });
  return (await r.json()).ok === true;
}

async function allow(env, ip) {
  const ns = env.RL;   // Durable Object counters (a fixed window each), strongly consistent
  if (!ns) return true;
  return (await hit(ns, 'ip:' + ip, PER_IP, WINDOW)) && (await hit(ns, 'g', GLOBAL, WINDOW));
}

export async function onRequestPost({ request, env }) {
  try {
    if (!/^[0-9a-f]{64}$/.test(env.AR_K || '') || !/^[0-9a-f]{64}$/.test(env.AR_V || '')) return none();
    const body = await request.json();
    const q = String((body && body.p) || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (q.length < 8 || q.length > 64) return none();
    if (!(await allow(env, request.headers.get('CF-Connecting-IP') || 'x'))) return none();
    const key = await crypto.subtle.importKey('raw', unhex(env.AR_K), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const v = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(q)));
    if (!same(v, env.AR_V)) return none();
    return new Response(JSON.stringify({ k: env.AR_K }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  } catch {
    return none();
  }
}
