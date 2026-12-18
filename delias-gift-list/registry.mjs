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
    if (!listing && !(giftRoute && known.has(giftRoute[1]))) return json({}, 404);
    const guest = request.headers.get('X-Guest-Key');
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(guest || '')) return json({}, 400);
    try {
      if (listing) {
        const {results} = await env.DB.prepare('SELECT gift_id, guest_key = ? AS mine FROM reservations').bind(guest).all();
        const taken = new Map(results.map(row => [row.gift_id, Boolean(row.mine)]));
        return json(gifts.filter(gift => !taken.has(gift.id) || taken.get(gift.id)).map(gift => ({...gift, mine:taken.has(gift.id)})));
      }
      if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return json({}, 403);
      const id = giftRoute[1];
      if (request.method === 'POST') {
        // The primary key and conditional update make retries safe and admit only one guest.
        const result = await env.DB.prepare(
          'INSERT INTO reservations (gift_id,guest_key) VALUES (?,?) ON CONFLICT(gift_id) DO UPDATE SET guest_key=excluded.guest_key WHERE reservations.guest_key=excluded.guest_key'
        ).bind(id, guest).run();
        return json({}, result.meta.changes ? 200 : 409);
      }
      if (request.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM reservations WHERE gift_id=? AND guest_key=?').bind(id,guest).run();
        return json({});
      }
      return json({},405);
    } catch {
      return json({error:'Gift list temporarily unavailable'},503);
    }
  }};
}
