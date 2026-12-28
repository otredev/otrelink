// Cloudflare Pages Function: /<slug>  (one path segment, e.g. /otrebeh)
// Link previews (WhatsApp, iMessage, X, Facebook, LinkedIn, Slack…) don't run JavaScript,
// so the page's title, description and image are written into the HTML here, before it
// is sent: the app shell (index.html) + this page's data from the API (cached 5 min).
// Needs the VITE_API_URL variable (the same one the build uses).
// The page itself is rendered here too (same renderer as the app), so search engines and AI
// crawlers that don't run JavaScript read the real content; the app then takes it over.
// Anything that isn't a page (a file such as /sw.js or /favicon.svg) passes through untouched.

import { renderPage, contentStamp } from '../packages/core/src/render.js';
import { pageLanguage, resolveLanguage, hasSecondLanguage, otherLanguage } from '../packages/core/src/translate.js';
import { pageJsonLd, jsonLdScript, isThinPage } from '../packages/core/src/seo.js';
import { pageMarkdown } from '../packages/core/src/markdown.js';
import { pageTitle, pageDescription } from '../packages/core/src/business.js';
import { displayPage } from '../packages/core/src/variables.js';

const SECURITY_HEADERS = {
  // Same as public/_headers, which Cloudflare doesn't apply to Function responses.
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; upgrade-insecure-requests",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

const httpsUrl = (v) => (/^https:\/\/[^\s"'<>]+$/i.test(String(v || '')) ? String(v) : '');
const clip = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);

// Page data, in the same JSON the public API answers ({ page } or { missing: true }).
// 1. The published copy in R2 (pages/<slug>.json), written by the app (Render) whenever the
//    page changes (apps/web/lib/snapshots.js): no request to Render or MongoDB.
// 2. A page without a copy yet (published before copies existed): ask the API, which writes
//    the copy for the next visits. With PAGES_FROM_COPIES=only, a page without a copy is 404.
// → { page, missing, json } — `json` is embedded in the HTML so the browser needs no request either.
async function loadPage(api, slug, request, env) {
  try {
    const saved = await env.MEDIA?.get(`pages/${slug}.json`);
    if (saved) {
      const json = await saved.text();
      const data = JSON.parse(json);
      if (data.missing) return { missing: true };
      if (data.page) return { page: data.page, json };
    }
  } catch (err) {
    console.error('[otrelink] page copy unreadable', slug, err?.message || err);
  }
  if (env.PAGES_FROM_COPIES === 'only' || !api) return env.PAGES_FROM_COPIES === 'only' ? { missing: true } : {};
  try {
    const res = await fetch(`${api}/api/public/${encodeURIComponent(slug)}`, {
      headers: {
        Accept: 'application/json',
        // The API rate-limits per visitor: pass the visitor's IP instead of Cloudflare's.
        'X-Forwarded-For': request.headers.get('CF-Connecting-IP') || '',
        // Tells the API to write the copy (see apps/web/app/api/public/[slug]/route.js).
        'X-Otrelink-Copy': 'missing',
      },
      cf: { cacheTtlByStatus: { '200-299': 300, '404': 60, '500-599': 0 }, cacheEverything: true },
      // The API can take a minute to wake up: don't keep visitors and search engines waiting
      // (the app shell still loads the page in the browser).
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { missing: true };
    if (!res.ok) return {};
    const json = await res.text();
    return { page: JSON.parse(json).page, json };
  } catch {
    return {};
  }
}

// The page data inside the HTML (<script id="ol-page">): the app reads it instead of asking
// the API. "<" is escaped so the data can never close the script tag.
const embed = (slug, json) => `<script type="application/json" id="ol-page" data-slug="${slug.replace(/[^\w-]/g, '')}">${json.replace(/</g, '\\u003c')}</script>`;

export async function onRequestGet({ request, params, env, next }) {
  const slug = String(params.slug || '');
  // /@username → /username (one address per page).
  if (/^@[\w-]{1,60}$/.test(slug)) {
    const to = new URL(request.url);
    to.pathname = `/${slug.slice(1)}`;
    return Response.redirect(to.toString(), 301);
  }
  // IndexNow key file (/<INDEXNOW_KEY>.txt): proves to Bing, Yandex… that the pings
  // the app sends when a page changes come from this site (apps/web/lib/indexnow.js).
  const key = String(env.INDEXNOW_KEY || '');
  if (/^[\w-]{8,128}$/.test(key) && slug === `${key}.txt`) {
    return new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
  }
  // /<slug>.md: the page as Markdown, for AI assistants.
  const md = /^([\w-]{1,60})\.md$/.exec(slug);
  if (md) return markdown(md[1], { request, env, next });
  // Files (sw.js, favicon.svg, 404.html…) and anything that can't be a page.
  if (!slug || slug.includes('.') || !/^[\w-]{1,60}$/.test(slug)) return next();
  // Google Search Console check (public/google3d948c8e4fd24b20.html): Cloudflare Pages serves
  // it without the extension, which looks like a slug.
  if (slug === 'google3d948c8e4fd24b20') return next();

  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  const shell = await env.ASSETS.fetch(new URL('/', request.url));
  if (!shell.ok) return shell;

  const wanted = slug.toLowerCase();
  const { page, missing, json } = await loadPage(api, wanted, request, env);
  const headers = new Headers(shell.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');

  // Unknown or unpublished page: the app shows its "not found" screen (told by the embedded
  // data, without asking the API); crawlers get a real 404.
  if (missing) {
    const gone = new HTMLRewriter().on('body', { element(el) { el.append(embed(wanted, '{"missing":true}'), { html: true }); } });
    return gone.transform(new Response(shell.body, { status: 404, headers }));
  }
  if (!page) return new Response(shell.body, { status: shell.status, headers });

  // Language: the page's own, or its second language with ?lang=xx (each one is its own
  // address for search engines, linked with hreflang).
  const reqUrl = new URL(request.url);
  const source = pageLanguage(page);
  const lang = resolveLanguage(page, reqUrl.searchParams.get('lang'));
  // In the language shown, with the page variables ({{name}}) filled in.
  const shown = displayPage(page, lang);
  const s = shown.settings || {};
  const p = shown.profile || {};
  // The owner's SEO title, or "Name · Category in City" from the business info.
  const title = clip(pageTitle(shown, lang), 90);
  const desc = clip(pageDescription(shown), 200);
  // Pages marked as sensitive don't show a picture in previews.
  const image = s.sensitive ? '' : httpsUrl(s.ogImage) || httpsUrl(p.avatar);
  const base = `${reqUrl.origin}/${page.slug}`;
  const langUrl = (l) => (l === source ? base : `${base}?lang=${l}`);
  const url = langUrl(lang);
  // Hidden by the owner, or still the empty starter page: not listed by search engines.
  const noIndex = s.noIndex || isThinPage(page);

  const meta = { description: desc, 'og:title': title, 'og:description': desc, 'og:image': image };
  const extra = [
    // "Hide from search engines" (Settings): tell crawlers not to list the page.
    ...(noIndex ? [['name', 'robots', 'noindex']] : []),
    ['property', 'og:url', url], ['property', 'og:type', 'profile'], ['property', 'og:site_name', 'Otrelink'],
    ['name', 'twitter:title', title], ['name', 'twitter:description', desc],
    ...(image ? [['name', 'twitter:image', image], ['property', 'og:image:alt', title]] : []),
    ['property', 'og:locale', lang === 'es' ? 'es_ES' : 'en_US'],
  ];
  // Both languages, when the page has a second one.
  const alternates = hasSecondLanguage(page)
    ? [[source, langUrl(source)], [otherLanguage(source), langUrl(otherLanguage(source))], ['x-default', base]]
    : [];
  const ld = noIndex ? '' : jsonLdScript(pageJsonLd(shown, { url, lang }));
  const mdUrl = `${base}.md${lang === source ? '' : `?lang=${lang}`}`;
  // Same options as the app (main.js) + the text of HTML blocks for crawlers.
  let body = '';
  try {
    const home = String(env.VITE_HOME_URL || api);
    // Blocks talk to the public API on this same site (functions/api/public/*, the DB Worker).
    const r = renderPage(page, { mode: 'live', lang, footerUrl: home, legalUrl: api, apiBase: reqUrl.origin, crawlerText: true });
    const fonts = r.fontsHref ? `<link rel="stylesheet" href="${r.fontsHref.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">` : '';
    body = `${fonts}<style>${r.css.replace(/<\/style/gi, '<\\/style')}</style>${r.html}`;
  } catch (err) {
    console.error('[otrelink] server render failed', err); // the app still renders it in the browser
  }

  const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // The app compares this stamp with the data it reads from <script id="ol-page">.
  const embedded = json.replace(/</g, '\\u003c');

  const html = new HTMLRewriter()
    .on('html', { element(el) { el.setAttribute('lang', lang); } })
    .on('#app', {
      element(el) {
        if (!body) return;
        el.setInnerContent(body, { html: true });
        el.setAttribute('data-ssr', `${lang}:${contentStamp(embedded)}`);
      },
    })
    .on('body', { element(el) { el.append(embed(wanted, json), { html: true }); } })
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"], meta[property^="og:"]', {
      element(el) {
        const key = el.getAttribute('property') || el.getAttribute('name');
        if (key in meta) el.setAttribute('content', meta[key]);
      },
    })
    .on('meta[name="twitter:card"]', { element(el) { el.setAttribute('content', image ? 'summary_large_image' : 'summary'); } })
    .on('head', {
      element(el) {
        el.append(extra.map(([k, n, v]) => `<meta ${k}="${n}" content="${attr(v)}">`).join('')
          + `<link rel="canonical" href="${attr(url)}">`
          + alternates.map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${attr(href)}">`).join('')
          + (noIndex ? '' : `<link rel="alternate" type="text/markdown" href="${attr(mdUrl)}">`)
          + (ld ? `<script type="application/ld+json">${ld}</script>` : ''), { html: true });
      },
    })
    .transform(new Response(shell.body, { status: 200, headers }));
  return html;
}

// /<slug>.md — same rules as the page: only pages search engines may list.
async function markdown(slug, { request, env }) {
  const api = String(env.VITE_API_URL || '').replace(/\/$/, '');
  const text = (body, status) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const { page, missing } = await loadPage(api, slug.toLowerCase(), request, env);
  if (missing) return text('Not found\n', 404);
  if (!page) return text('The page could not be loaded. Try again later.\n', 503);
  const s = page.settings || {};
  if (s.noIndex || s.sensitive || isThinPage(page)) return text('Not found\n', 404);
  const reqUrl = new URL(request.url);
  const source = pageLanguage(page);
  const lang = resolveLanguage(page, reqUrl.searchParams.get('lang'));
  const base = `${reqUrl.origin}/${page.slug}`;
  const url = lang === source ? base : `${base}?lang=${lang}`;
  const headers = new Headers({
    'Content-Type': 'text/markdown; charset=utf-8',
    'Content-Language': lang,
    'Cache-Control': 'public, max-age=300',
    // The HTML page is the one to show in search results.
    Link: `<${url}>; rel="canonical"`,
    'X-Robots-Tag': 'noindex',
  });
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(pageMarkdown(displayPage(page, lang), { url, lang }), { headers });
}
