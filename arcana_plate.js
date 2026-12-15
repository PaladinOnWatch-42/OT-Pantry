// Pages Function: POST /api/p. A tap on the 404 page sends its scene and position (percent of the
// image); the hit test happens here, so the page carries no hotspot map. A hit returns that plate's
// QR path and its box (so the page can reopen it without asking); everything else, a miss, a
// malformed request or a throttled one, gets the same empty answer (no acknowledgement).
//
// KV binding REWARD: key "p" holds {"s":{scene:[[x,y,w,h,path],...]},"b":[[x,y,w,h,path],...]}.
// Durable Object binding RL: a click throttle, looser than the answer throttle in /api/h.
// Without the binding the function does not throttle.
const PER_IP = 1000, GLOBAL = 30000, WINDOW = 3600000;   // taps per hour
const none = () => new Response('{}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function hit(ns, name, cap, win) {
  const r = await ns.get(ns.idFromName(name)).fetch('https://rl/', { method: 'POST', body: JSON.stringify({ cap, win }) });
  return (await r.json()).ok === true;
}

async function allow(env, ip) {
  const ns = env.RL;
  if (!ns) return true;
  return (await hit(ns, 'tap1:' + ip, PER_IP, WINDOW)) && (await hit(ns, 'tap1:g', GLOBAL, WINDOW));
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const k = typeof body.k === 'string' && body.k.length <= 24 ? body.k : '';
    const x = Number(body.x), y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return none();
    if (!(await allow(env, request.headers.get('CF-Connecting-IP') || 'x'))) return none();
    const t = env.REWARD ? await env.REWARD.get('p', 'json') : null;   // always read, so a miss costs what a hit costs
    if (!t) return none();
    const rows = k === '' ? t.b : (Object.prototype.hasOwnProperty.call(t.s, k) ? t.s[k] : []);
    for (const r of rows) {
      if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) {
        return new Response(JSON.stringify({ r: r.slice(0, 4), d: r[4] }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
    }
    return none();
  } catch {
    return none();
  }
}
