// Cloudflare Pages Function: /api/public/* — the public API the page uses (reviews, surveys,
// orders, bookings, loyalty cards, notifications, reports, invoices, Explore…).
// Handled by the DB Worker (workers/db, Durable Object binding DB), which runs the same
// route files as Render straight against MongoDB. Without that binding, or when the Worker
// says it can't (no database, unknown path: header X-Otrelink-Fallback), the request goes
// to the API on Render as before. /api/public/track has its own function (track.js).
const FORWARD = ['content-type', 'accept', 'accept-language', 'user-agent', 'authorization', 'x-otrelink-copy'];

async function handle({ request, env }) {
  const url = new URL(request.url);
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > 1_000_000) return new Response(null, { status: 413 });
  const headers = new Headers();
  for (const h of FORWARD) if (request.headers.has(h)) headers.set(h, request.headers.get(h));

  if (env.DB) {
    try {
      const stub = env.DB.get(env.DB.idFromName('main'), env.DB_LOCATION ? { locationHint: env.DB_LOCATION } : undefined);
      const inner = new Headers(headers);
      // The routes read the visitor's IP and country from Cloudflare's headers (lib/ip.js).
      inner.set('cf-connecting-ip', request.headers.get('CF-Connecting-IP') || '');
      inner.set('cf-ipcountry', request.headers.get('CF-IPCountry') || '');
      const res = await stub.fetch(new Request(url.toString(), { method: request.method, headers: inner, body }));
      if (!res.headers.has('X-Otrelink-Fallback')) return res;
    } catch (err) {
      console.error('[otrelink] DB Worker unreachable', err?.message || err);
    }
  }

  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  if (!api) return new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '');
  const res = await fetch(`${api}${url.pathname}${url.search}`, { method: request.method, headers, body }).catch(() => null);
  return res || new Response(JSON.stringify({ error: 'unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
}

export const onRequest = handle;
