// Fixed-window counter, one Durable Object per key (an IP, or "g" for everyone).
export class RL {
  constructor(state) { this.s = state; }
  async fetch(req) {
    const { cap, win } = await req.json();
    const now = Date.now();
    let st = (await this.s.storage.get('w')) || { t: now, n: 0 };
    if (now - st.t >= win) st = { t: now, n: 0 };
    if (st.n >= cap) return Response.json({ ok: false });
    st.n += 1;
    await this.s.storage.put('w', st);
    return Response.json({ ok: true });
  }
}
export default { fetch() { return new Response('', { status: 404 }); } };
