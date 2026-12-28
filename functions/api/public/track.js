// Cloudflare Pages Function: POST /api/public/track — a visit or a click from the public page.
// Goes straight to MongoDB through the DB Worker (workers/db, Durable Object binding DB), so
// Render is not involved. Without that binding, or if the database can't be reached, the
// event goes to the API on Render as before.
export async function onRequestPost({ request, env }) {
  const body = await request.text();
  if (body.length > 4000) return new Response(null, { status: 413 });
  const visitor = {
    'x-visitor-ip': request.headers.get('CF-Connecting-IP') || '',
    'x-visitor-ua': request.headers.get('User-Agent') || '',
    'x-visitor-country': request.headers.get('CF-IPCountry') || '',
  };
  if (env.DB) {
    try {
      const stub = env.DB.get(env.DB.idFromName('main'), env.DB_LOCATION ? { locationHint: env.DB_LOCATION } : undefined);
      const res = await stub.fetch('https://otrelink-db/track', { method: 'POST', body, headers: visitor });
      if (res.status !== 503) return new Response(null, { status: res.status });
    } catch (err) {
      console.error('[otrelink] DB Worker unreachable', err?.message || err);
    }
  }
  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  if (!api) return new Response(null, { status: 503 });
  const res = await fetch(`${api}/api/public/track`, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'text/plain', 'User-Agent': visitor['x-visitor-ua'], 'X-Forwarded-For': visitor['x-visitor-ip'], 'CF-IPCountry': visitor['x-visitor-country'] },
  }).catch(() => null);
  return new Response(null, { status: res?.status || 503 });
}
