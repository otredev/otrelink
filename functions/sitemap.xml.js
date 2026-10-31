// Cloudflare Pages Function: /sitemap.xml
// Lists every page search engines may show (published, not sensitive, not hidden from
// search), from the API (/api/public/sitemap). Cached for an hour. Submit it in Google
// Search Console as "sitemap.xml". Needs the VITE_API_URL variable.
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The API (Render) can take a minute to wake up, and search engines give up long before
// that. So it gets a few seconds, and the last good list (kept in the R2 bucket MEDIA)
// is used when it is slow or down. Also used by llms.txt.js.
const BACKUP = 'seo/sitemap-pages.json';

export async function sitemapPages(env, waitUntil) {
  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  if (api) {
    try {
      const res = await fetch(`${api}/api/public/sitemap`, {
        headers: { Accept: 'application/json' },
        cf: { cacheTtlByStatus: { '200-299': 3600, '400-599': 0 }, cacheEverything: true },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const pages = (await res.json()).pages || [];
        if (env.MEDIA && pages.length) {
          waitUntil?.(env.MEDIA.put(BACKUP, JSON.stringify(pages), { httpMetadata: { contentType: 'application/json' } }).catch(() => {}));
        }
        return pages;
      }
    } catch { /* slow or down: use the backup */ }
  }
  try {
    const saved = await env.MEDIA?.get(BACKUP);
    if (saved) return JSON.parse(await saved.text());
  } catch { /* no backup yet */ }
  return [];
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
