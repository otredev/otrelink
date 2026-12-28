// Published copies of the public pages in Cloudflare R2 ("pages/<slug>.json").
// The public page (Cloudflare Pages, functions/[slug].js) reads them straight from the
// bucket, so showing a page never needs this app (Render) or MongoDB.
//
// A copy holds exactly what GET /api/public/<slug> answers: { page } for a page visitors
// can see, or { missing: true } for one they can't (unpublished, deleted, renamed, owner
// banned or unconfirmed), so the page answers 404 without asking this app.
// Copies are written by lib/db/with-snapshots.js whenever a page or its owner's plan changes.
import { toPublicPage } from './pages.js';
import { ownerPlan } from './plans.js';
import { r2Configured, r2Put } from './storage.js';

export const snapshotKey = (slug) => `pages/${String(slug).toLowerCase()}.json`;
export const snapshotsOn = () => r2Configured();

/** The text of a page's copy (same JSON as the public API). */
export async function snapshotBody(db, page) {
  const plan = page?.settings?.published ? await ownerPlan(db, page) : null;
  return page?.settings?.published && plan ? JSON.stringify({ page: toPublicPage(page, plan) }) : JSON.stringify({ missing: true });
}

const put = (slug, body) => r2Put(snapshotKey(slug), body, { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' });

/** Write the copy of a page now. */
export async function writeSnapshot(db, page) {
  if (!snapshotsOn() || !page?.slug) return;
  await put(page.slug, await snapshotBody(db, page));
}

/** Mark an address as gone (deleted page, old name after a rename). */
export async function writeMissing(slug) {
  if (!snapshotsOn() || !slug) return;
  await put(slug, JSON.stringify({ missing: true }));
}

// Saves never wait for R2, and a failed copy never fails a save: it is logged, and the
// public page then falls back to asking this app (see functions/[slug].js).
export function inBackground(promise, what) {
  Promise.resolve(promise).catch((err) => console.warn(`[otrelink] page copy (${what}) failed:`, err?.message || err));
}
