// IndexNow: tells Bing (which also feeds ChatGPT search and Copilot), Yandex, Seznam… right
// away that a public page changed, instead of waiting for them to crawl it again.
// Needs INDEXNOW_KEY (8–128 letters, digits or dashes), set to the same value here and in the
// Cloudflare Pages project, which serves the key file at <page url>/<key>.txt
// (functions/[slug].js). Without it, nothing is sent.
import { isThinPage } from '@otrelink/core';
import { config } from './config.js';

const KEY = String(process.env.INDEXNOW_KEY || '');
const ENABLED = /^[\w-]{8,128}$/.test(KEY) && /^https:\/\//.test(config.pageUrl);
// The dashboard saves often: one ping per page every 10 minutes is enough.
const GAP = 10 * 60e3;
const LAST = Symbol.for('otrelink.indexnow');
const last = (globalThis[LAST] ||= new Map());

/** Whether search engines should hear about this page (published and listable). */
const listable = (p) => Boolean(p?.settings?.published && !p.settings.noIndex && !p.settings.sensitive && !isThinPage(p));

/**
 * Call after saving a page with its state before and after. Pings when the page is listable
 * now, or was until this save (so engines also learn it is gone). Never throws or waits.
 */
export function pingPageChange(before, after) {
  if (!ENABLED || !(listable(before) || listable(after))) return;
  // Published, unpublished or renamed: always. Plain edits: at most every GAP per page.
  const changed = before?.slug !== after?.slug || listable(before) !== listable(after);
  const id = after?.id || before?.id;
  if (!changed && Date.now() - (last.get(id) || 0) < GAP) return;
  last.set(id, Date.now());
  const slugs = [listable(after) && after.slug, listable(before) && before.slug].filter(Boolean);
  const urls = [...new Set(slugs)].map((slug) => `${config.pageUrl}/${slug}`);
  if (!urls.length) return;
  const host = new URL(config.pageUrl).host;
  fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${config.pageUrl}/${KEY}.txt`, urlList: urls }),
    signal: AbortSignal.timeout(8000),
  }).then((res) => {
    if (!res.ok && res.status !== 202) console.warn(`[otrelink] IndexNow answered ${res.status}`);
  }).catch((err) => console.warn('[otrelink] IndexNow ping failed:', err?.message || err));
}
