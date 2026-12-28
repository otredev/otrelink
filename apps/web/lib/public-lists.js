// Lists shown on the public site that span many pages: the sitemap (and llms.txt) and
// Explore. The API routes answer them, and copies are kept in R2 so the public page
// (Cloudflare) reads them without asking this app:
//   seo/sitemap-pages.json  → functions/sitemap.xml.js, functions/llms.txt.js
//   lists/explore.json      → functions/explore.json.js
// The copies are rewritten a minute after any page change (with-snapshots.js) and every
// 10 minutes by the cron (Explore depends on visits).
import { isThinPage, safeUrl } from '@otrelink/core';
import { ownerPlan } from './plans.js';
import { r2Configured, r2Put } from './storage.js';

const SITEMAP = Symbol.for('otrelink.sitemap');
const EXPLORE = Symbol.for('otrelink.explore');

/** Published pages search engines may list: [{ slug, updatedAt, title, description }]. Cached an hour. */
export async function sitemapPages(db, { fresh = false } = {}) {
  const cached = globalThis[SITEMAP];
  if (!fresh && cached && Date.now() - cached.at < 60 * 60e3) return cached.list;
  const pages = await db.pages.listForSitemap();
  const owners = new Map();
  for (const id of new Set(pages.map((p) => p.userId))) {
    const u = id ? await db.users.findById(id) : null;
    owners.set(id, Boolean(u && !u.banned && u.emailVerified !== false));
  }
  const list = pages.filter((p) => owners.get(p.userId) && !isThinPage(p)).map((p) => ({
    slug: p.slug,
    updatedAt: p.updatedAt || '',
    title: String(p.settings?.seoTitle || p.profile?.title || '').slice(0, 120),
    description: String(p.settings?.seoDescription || p.profile?.bio || '').replace(/\s+/g, ' ').trim().slice(0, 300),
  }));
  globalThis[SITEMAP] = { at: Date.now(), list };
  return list;
}

/** Explore: the 11 most visited pages (30 days) that opted in: [{ id, slug, title, avatar }]. Cached 10 min. */
export async function explorePages(db, { fresh = false } = {}) {
  const cached = globalThis[EXPLORE];
  if (!fresh && cached && Date.now() - cached.at < 10 * 60e3) return cached.list;
  const candidates = await db.pages.listForExplore();
  const views = candidates.length ? await db.events.viewCounts(candidates.map((p) => p.id), new Date(Date.now() - 30 * 864e5)) : {};
  const list = [];
  for (const p of candidates.sort((a, b) => (views[b.id] || 0) - (views[a.id] || 0))) {
    if (list.length >= 11) break; // one spare, in case the visitor is on one of them
    if (!(await ownerPlan(db, p))) continue;
    list.push({ id: p.id, slug: p.slug, title: p.profile?.title || `@${p.slug}`, avatar: safeUrl(p.profile?.avatar, { allowRelative: false }) || '' });
  }
  globalThis[EXPLORE] = { at: Date.now(), list };
  return list;
}

const LAST = Symbol.for('otrelink.lists.written');

/** Rewrite both copies in R2 now. */
export async function writeListCopies(db) {
  if (!r2Configured()) return;
  const [sitemap, explore] = await Promise.all([sitemapPages(db, { fresh: true }), explorePages(db, { fresh: true })]);
  const opts = { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' };
  await Promise.all([
    r2Put('seo/sitemap-pages.json', JSON.stringify(sitemap), opts),
    r2Put('lists/explore.json', JSON.stringify({ at: new Date().toISOString(), pages: explore }), opts),
  ]);
  globalThis[LAST] = Date.now();
}

const TIMER = Symbol.for('otrelink.lists.timer');

/** After a page change: rewrite the copies in a minute (many saves in a row → one write). */
export function refreshListsSoon(db) {
  if (!r2Configured() || globalThis[TIMER]) return;
  globalThis[TIMER] = setTimeout(() => {
    globalThis[TIMER] = null;
    writeListCopies(db).catch((err) => console.warn('[otrelink] list copies failed:', err?.message || err));
  }, 60e3);
  globalThis[TIMER].unref?.();
}

/** From the cron: rewrite them when the last write is 10 minutes old or more. */
export async function refreshListsIfOld(db) {
  if (!r2Configured() || Date.now() - (globalThis[LAST] || 0) < 10 * 60e3) return false;
  await writeListCopies(db);
  return true;
}
