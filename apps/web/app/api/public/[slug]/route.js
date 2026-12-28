import { sanitizeSlug } from '@otrelink/core';
import { getDb } from '@/lib/db';
import { toPublicPage } from '@/lib/pages';
import { ownerPlan } from '@/lib/plans';
import { handler, corsHeaders, rateLimit } from '@/lib/http';
import { writeSnapshot, snapshotsOn, inBackground } from '@/lib/snapshots';
import { NextResponse } from 'next/server';

// Public page data for the link page app. No auth.
export const GET = handler(async (req, { params }) => {
  await rateLimit(req, 'public', 300, 60 * 1000);
  const headers = corsHeaders(req);
  const slug = sanitizeSlug((await params).slug);
  const db = await getDb();
  const page = slug ? await db.pages.findBySlug(slug) : null;
  // Pages of banned accounts are not shown.
  const plan = page?.settings?.published ? await ownerPlan(db, page) : null;
  // The public page asked here because it found no published copy in R2: write it now,
  // so the next visits don't need this app (lib/snapshots.js).
  // Only for pages that exist: unknown names never create files in R2.
  if (page && snapshotsOn() && req.headers.get('x-otrelink-copy') === 'missing') {
    inBackground(writeSnapshot(db, page), slug);
  }
  if (!page || !page.settings?.published || !plan) {
    return NextResponse.json({ error: 'not_found' }, { status: 404, headers });
  }
  return NextResponse.json(
    { page: toPublicPage(page, plan) },
    { headers: { ...headers, 'Cache-Control': 'public, max-age=10, stale-while-revalidate=60' } },
  );
});

export const OPTIONS = (req) => new Response(null, { status: 204, headers: corsHeaders(req) });
