// Cloudflare Pages Function: /explore.json?exclude=<pageId> — footer → Explore: the 10 most
// visited pages that opted in. Read from the copy in R2 (lists/explore.json), which the app
// rewrites every 10 minutes and after page changes (apps/web/lib/public-lists.js), so it
// needs no request to Render. Without a copy yet: 404, and the page asks the API instead.
export async function onRequestGet({ request, env }) {
  let pages = null;
  try {
    const saved = await env.MEDIA?.get('lists/explore.json');
    if (saved) pages = JSON.parse(await saved.text()).pages || [];
  } catch { /* unreadable */ }
  if (!pages) return new Response('Not found', { status: 404 });
  const exclude = new URL(request.url).searchParams.get('exclude') || '';
  const list = pages.filter((p) => p.id !== exclude).slice(0, 10).map(({ slug, title, avatar }) => ({ slug, title, avatar }));
  return new Response(JSON.stringify({ pages: list }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}
