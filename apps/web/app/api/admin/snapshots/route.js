import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { handler, json, error } from '@/lib/http';
import { writeSnapshot, snapshotsOn } from '@/lib/snapshots';

// Admin: rewrite the published copy of every page in R2 (lib/snapshots.js). Run it once
// after turning copies on, and after changing settings that affect every page
// (VAPID keys, plans). Pages are written one after another.
//   POST (Authorization: Bearer ADMIN_API_KEY) → { pages, written, failed: [slug…] }
export const POST = handler(async (req) => {
  requireAdmin(req);
  if (!snapshotsOn()) return error(400, 'r2_not_configured');
  const db = await getDb();
  const ids = await db.pages.listAllIds();
  let written = 0;
  const failed = [];
  for (const id of ids) {
    const page = await db.pages.findById(id);
    if (!page) continue;
    try { await writeSnapshot(db, page); written++; } catch { failed.push(page.slug); }
  }
  return json({ pages: ids.length, written, failed });
});
