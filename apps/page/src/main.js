// Otrelink public page. Plain JavaScript: fetch the page, render it with the
// shared renderer from @otrelink/core, and send analytics beacons.
import { mountPage, hydratePage, contentStamp, resolveDesign, pickLanguage, displayPage, pageTitle, pageDescription, visitReferrer } from '@otrelink/core';
import { getGeo, visitContext, privacyMode } from './geo.js';
import { setupNotify, addAppLinks } from './notify.js';
import { setupFooter } from './footer.js';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const HOME = import.meta.env.VITE_HOME_URL || API;
// Served by Cloudflare (the page data came embedded, see functions/[slug].js): the public API
// is on this same site, answered by the DB Worker straight from MongoDB without Render
// (functions/api/public/*). Elsewhere (local dev, GitHub Pages): the API on Render.
const onCloudflare = () => Boolean(document.getElementById('ol-page'));
const PUBLIC_API = () => (onCloudflare() ? location.origin : API);
const app = document.getElementById('app');

// Slug from /username, /@username or ?u=username
function getSlug() {
  const q = new URLSearchParams(location.search).get('u');
  if (q) return q;
  // Ignore the base path (e.g. "/otrelink/" on GitHub Pages).
  const base = import.meta.env.BASE_URL || '/';
  const path = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : location.pathname;
  return decodeURIComponent(path.split('/').filter(Boolean)[0] || '').replace(/^@/, '');
}

function visitorId() {
  // No stored ID where consent would be needed (EEA/UK/CH) or with Global Privacy Control.
  if (privacyMode()) return '';
  try {
    let id = localStorage.getItem('ol_v');
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ol_v', id); }
    return id;
  } catch { return ''; }
}

// Location (when it arrives) and time context go with every event.
let geo = null;
const geoReady = getGeo().then((g) => { geo = g; return g; });

function track(pageId, payload) {
  const body = JSON.stringify({ pageId, visitor: visitorId(), ...visitContext(), ...(geo || {}), ...payload });
  const url = `${PUBLIC_API()}/api/public/track`;
  // sendBeacon survives navigation; text/plain avoids a CORS preflight.
  if (navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
  fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
}

function setMeta(page, lang) {
  // Same as the server (functions/[slug].js): SEO title or "Name · Category in City".
  const title = pageTitle(page, lang);
  const desc = pageDescription(page);
  const image = page.settings.ogImage || page.profile.avatar || '';
  document.title = title;
  const set = (sel, v) => document.querySelector(sel)?.setAttribute('content', v);
  set('meta[name="description"]', desc);
  set('meta[property="og:title"]', title);
  set('meta[property="og:description"]', desc);
  set('meta[property="og:image"]', image);
  // Browser chrome color follows the wallpaper when it's a plain color.
  const d = resolveDesign(page.design);
  const color = d.wallpaper.color || d.wallpaper.bg || d.wallpaper.from;
  if (color) {
    const m = document.createElement('meta');
    m.name = 'theme-color';
    m.content = color.slice(0, 7);
    document.head.append(m);
    document.body.style.background = color;
  }
}

function showState(title, text) {
  app.innerHTML = `<div class="ol-state"><div><h1>${title}</h1><p>${text}</p><a href="${HOME}">Create your own page</a></div></div>`;
}

async function main() {
  const slug = getSlug();
  if (!slug) return showState('Otrelink', 'Add a username to the URL, like /yourname.');
  try {
    // The server put the page data in the HTML (functions/[slug].js, from the copy in R2):
    // no request to the API. Without it (local dev, ?u=…), ask the API.
    const embedded = document.getElementById('ol-page');
    let text = embedded && embedded.dataset.slug === slug.toLowerCase() ? embedded.textContent : '';
    if (!text) {
      const res = await fetch(`${API}/api/public/${encodeURIComponent(slug)}`);
      if (res.status === 404) return showState('Page not found', `There's no page at /${slug} yet.`);
      if (!res.ok) throw new Error(String(res.status));
      text = await res.text();
    }
    const data = JSON.parse(text);
    if (data.missing || !data.page) return showState('Page not found', `There's no page at /${slug} yet.`);
    const { page } = data;
    // Second language: ?lang=, the visitor's last choice or their browser's language.
    let lang = pickLanguage(page, window);
    setMeta(displayPage(page, lang), lang);
    // The server already rendered this page (functions/[slug].js): keep that HTML when it
    // was made from the same data and language, so nothing redraws; otherwise render again.
    const reuse = app.dataset.ssr === `${lang}:${contentStamp(text)}`;
    delete app.dataset.ssr;
    // Text the server added for crawlers only (HTML blocks): visitors see the real block.
    if (reuse) app.querySelectorAll('[data-ol-crawl]').forEach((el) => el.remove());
    (reuse ? hydratePage : mountPage)(app, page, {
      mode: 'live',
      lang,
      // The ES / EN switch re-renders in place; keep the tab title in that language.
      onLanguageChange: (l) => { lang = l; setMeta(displayPage(page, l), l); },
      footerUrl: HOME, // "Create your own Otrelink"
      legalUrl: API, // Cookies and Privacy pages live in the Otrelink app
      apiBase: PUBLIC_API(), // used by blocks that talk to the server (booking, reviews, orders…)
      onTrack: (target) => track(page.id, { type: 'click', target }),
    });
    // Footer sheets: Report, Explore, About this account.
    setupFooter({ page, api: PUBLIC_API(), getLang: () => lang });
    // Push notifications: sign-up sheet (button block, ?subscribe link or QR).
    if (page.notify) {
      addAppLinks(page);
      setupNotify({ page, api: PUBLIC_API(), getLang: () => lang, privacyUrl: `${API}/privacy` });
    }
    // The visit waits up to 3 s for the location; it is sent anyway if the visitor leaves first.
    let sent = false;
    const sendView = () => { if (!sent) { sent = true; track(page.id, { type: 'view', referrer: visitReferrer(document.referrer, new URLSearchParams(location.search).get('utm_source')) }); } };
    Promise.race([geoReady, new Promise((r) => setTimeout(r, 3000))]).then(sendView);
    addEventListener('pagehide', sendView, { once: true });
  } catch (err) {
    console.error(err);
    showState('Something went wrong', 'The page could not be loaded. Refresh to try again.');
  }
}

main();
