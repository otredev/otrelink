// Cloudflare Pages Function: /llms.txt (https://llmstxt.org) — a short guide for AI
// assistants: what this site is and every listed page, linked to its Markdown version
// (/<slug>.md, see [slug].js). Same pages as the sitemap. Needs the VITE_API_URL variable.
export async function onRequestGet({ request, env }) {
  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  const origin = new URL(request.url).origin;
  let pages = [];
  if (api) {
    try {
      const res = await fetch(`${api}/api/public/sitemap`, { headers: { Accept: 'application/json' }, cf: { cacheTtlByStatus: { '200-299': 3600, '400-599': 0 }, cacheEverything: true } });
      if (res.ok) pages = (await res.json()).pages || [];
    } catch { /* still a valid file, without the list */ }
  }
  const one = (s) => String(s || '').replace(/\s+/g, ' ').replace(/[[\]]/g, '').trim();
  const list = pages
    .filter((p) => /^[\w-]{1,60}$/.test(p.slug || ''))
    .map((p) => {
      const desc = one(p.description).slice(0, 200);
      return `- [${one(p.title) || `@${p.slug}`}](${origin}/${p.slug}.md)${desc ? `: ${desc}` : ''}`;
    });
  const body = [
    '# Otrelink',
    '',
    '> Link-in-bio pages of small businesses, creators and professionals, made with Otrelink.',
    '> Each page lists what the business offers, how to contact it, its links and frequently asked questions.',
    '',
    `Every page is at ${origin}/<username> and has a plain Markdown version at ${origin}/<username>.md.`,
    'Pages with a second language take ?lang=en or ?lang=es.',
    '',
    '## Pages',
    '',
    ...(list.length ? list : ['- (no pages listed yet)']),
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
