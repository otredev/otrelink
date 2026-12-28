// Wraps a database driver so every change that affects what visitors see of a page also
// rewrites its published copy in R2 (lib/snapshots.js): saving, renaming, publishing or
// deleting a page, the Today state, notification settings, and changes to the owner's plan
// or account (upgrade, downgrade, ban, email confirmed, account deleted).
import { writeSnapshot, writeMissing, inBackground } from '../snapshots.js';
import { refreshListsSoon } from '../public-lists.js';

// Owner fields that change which blocks, backgrounds or pages visitors get (see ownerPlan).
const OWNER_FIELDS = ['plan', 'banned', 'emailVerified', 'proTrial', 'billing', 'features', 'limits', 'pageLimit'];

export function withSnapshots(db) {
  // The page's own copy now; the sitemap and Explore lists a minute later (public-lists.js).
  const copy = (page) => { inBackground(writeSnapshot(db, page), page?.slug); refreshListsSoon(db); };
  const copyOwnerPages = (userId) => {
    inBackground(db.pages.listByUser(userId).then((list) => Promise.all(list.map((p) => writeSnapshot(db, p)))), `pages of ${userId}`);
    refreshListsSoon(db);
  };

  const pages = {
    ...db.pages,
    async create(page) {
      const created = await db.pages.create(page);
      copy(created);
      return created;
    },
    async update(id, patch) {
      const before = patch?.slug ? await db.pages.findById(id) : null;
      const updated = await db.pages.update(id, patch);
      if (updated) copy(updated);
      // Renamed: the old address is gone.
      if (before?.slug && updated?.slug && before.slug !== updated.slug) inBackground(writeMissing(before.slug), before.slug);
      return updated;
    },
    async remove(id) {
      const before = await db.pages.findById(id);
      await db.pages.remove(id);
      if (before?.slug) inBackground(writeMissing(before.slug), before.slug);
      refreshListsSoon(db);
    },
  };

  const users = {
    ...db.users,
    async update(id, patch) {
      const updated = await db.users.update(id, patch);
      if (patch && OWNER_FIELDS.some((k) => k in patch || Object.keys(patch).some((p) => p.startsWith(`${k}.`)))) copyOwnerPages(id);
      return updated;
    },
    async remove(id) {
      const list = await db.pages.listByUser(id).catch(() => []);
      const result = await db.users.remove(id);
      for (const p of list) inBackground(writeMissing(p.slug), p.slug);
      refreshListsSoon(db);
      return result;
    },
  };

  return { ...db, pages, users };
}
