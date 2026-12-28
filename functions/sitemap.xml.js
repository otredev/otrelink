// Cloudflare Pages Function: /sitemap.xml
// Lists every page search engines may show (published, not sensitive, not hidden from
// search, filled in). Submit it in Google Search Console as "sitemap.xml".
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The list comes from its copy in R2 (seo/sitemap-pages.json), which the app rewrites a
// minute after any page change (apps/web/lib/public-lists.js): no request to Render.
// Only while there is no copy yet, it asks the API (a few seconds at most) and keeps
// what it gets as the copy. Also used by llms.txt.js.
const COPY = 'seo/sitemap-pages.json';

export async function sitemapPages(env, waitUntil) {
  try {
    const saved = await env.MEDIA?.get(COPY);
    if (saved) return JSON.parse(await saved.text());
  } catch { /* unreadable: ask the API */ }
  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  if (!api) return [];
  try {
    const res = await fetch(`${api}/api/public/sitemap`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const pages = (await res.json()).pages || [];
    if (env.MEDIA && pages.length) {
      waitUntil?.(env.MEDIA.put(COPY, JSON.stringify(pages), { httpMetadata: { contentType: 'application/json' } }).catch(() => {}));
    }
    return pages;
  } catch {
    return [];
  }
}

export async function onRequestGet({ request, env, waitUntil }) {
  const origin = new URL(request.url).origin;
  const pages = await sitemapPages(env, waitUntil);
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + pages.filter((p) => /^[\w.-]{1,60}$/.test(p.slug || '')).map((p) => {
      const day = /^\d{4}-\d{2}-\d{2}/.test(p.updatedAt || '') ? `<lastmod>${p.updatedAt.slice(0, 10)}</lastmod>` : '';
      return `  <url><loc>${xml(`${origin}/${p.slug}`)}</loc>${day}</url>`;
    }).join('\n')
    + '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
