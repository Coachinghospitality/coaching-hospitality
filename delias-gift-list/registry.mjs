export function registry({page, gifts}) {
  const headers = {'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex'};
  const json = (data, status = 200) => Response.json(data, {status, headers});
  const known = new Set(gifts.map(gift => gift.id));

  return {async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' && request.method === 'GET') {
      return new Response(page, {headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
    }
    const giftRoute = /^\/api\/gifts\/([a-z0-9-]+)$/.exec(url.pathname);
    const listing = url.pathname === '/api/gifts' && request.method === 'GET';
    const locking = url.pathname === '/api/lock' && request.method === 'POST';
    if (!listing && !locking && !(giftRoute && known.has(giftRoute[1]))) return json({}, 404);
    const guest = request.headers.get('X-Guest-Key');
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(guest || '')) return json({}, 400);
    try {
      if (listing) {
        const {results} = await env.DB.prepare('SELECT gift_id, guest_key = ? AS mine, locked FROM reservations').bind(guest).all();
        const taken = new Map(results.map(row => [row.gift_id, row]));
        return json(gifts.filter(gift => !taken.has(gift.id) || taken.get(gift.id).mine).map(gift => ({...gift, mine:taken.has(gift.id), locked:Boolean(taken.get(gift.id)?.locked)})));
      }
      if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return json({}, 403);
      if (locking) {
        const choice = await request.json().catch(() => null);
        const ids = choice?.gifts;
        const name = typeof choice?.name === 'string' ? choice.name.trim() : '';
        if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) return json({},400);
        if (!Array.isArray(ids) || !ids.length || ids.length > known.size ||
            ids.some(id => !known.has(id)) || new Set(ids).size !== ids.length) return json({},400);
        const slots = ids.map(() => '?').join(',');
        // Confirm exactly the reviewed gifts, all together, even if another tab changed the basket.
        const owned = 'guest_key = ? AND gift_id IN (' + slots + ')';
        const labels = Object.fromEntries(gifts.filter(g => ids.includes(g.id)).map(g => [g.id,g.name]));
        const result = await env.DB.prepare(
          'UPDATE reservations SET locked=1, buyer_name=COALESCE(buyer_name, ?), ' +
          'gift_name=COALESCE(gift_name,(SELECT value FROM json_each(?) WHERE key=gift_id)) WHERE ' + owned +
          ' AND (SELECT COUNT(*) FROM reservations WHERE ' + owned + ') = ?'
        ).bind(name,JSON.stringify(labels),guest,...ids,guest,...ids,ids.length).run();
        return json({}, result.meta.changes === ids.length ? 200 : 409);
      }
      const id = giftRoute[1];
      if (request.method === 'POST') {
        // The primary key and conditional update make retries safe and admit only one guest.
        const result = await env.DB.prepare(
          'INSERT INTO reservations (gift_id,guest_key) VALUES (?,?) ON CONFLICT(gift_id) DO UPDATE SET guest_key=excluded.guest_key WHERE reservations.guest_key=excluded.guest_key'
        ).bind(id, guest).run();
        return json({}, result.meta.changes ? 200 : 409);
      }
      if (request.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM reservations WHERE gift_id=? AND guest_key=? AND locked=0').bind(id,guest).run();
        const {results} = await env.DB.prepare('SELECT 1 FROM reservations WHERE gift_id=? AND guest_key=? AND locked=1').bind(id,guest).all();
        if (results.length) return json({},409);
        return json({});
      }
      return json({},405);
    } catch {
      return json({error:'Gift list temporarily unavailable'},503);
    }
  }};
}
