import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { explorePages } from '@/lib/public-lists';
import { handler, corsHeaders, rateLimit } from '@/lib/http';

// Footer → Explore: the 10 most visited pages (last 30 days) whose owners turned on
// "Show my page in Explore". Published only, never pages with the sensitive content warning,
// nor of banned or unconfirmed accounts. Worked out at most every 10 minutes.
//   GET ?exclude=<pageId>  (the page the visitor is on)  → { pages: [{ slug, title, avatar }] }
export const GET = handler(async (req) => {
  await rateLimit(req, 'explore', 60, 60 * 1000);
  const exclude = new URL(req.url).searchParams.get('exclude') || '';
  const list = (await explorePages(await getDb())).filter((p) => p.id !== exclude).slice(0, 10);
  return NextResponse.json(
    { pages: list.map(({ slug, title, avatar }) => ({ slug, title, avatar })) },
    { headers: { ...corsHeaders(req), 'Cache-Control': 'public, max-age=300' } },
  );
});

export const OPTIONS = (req) => new Response(null, { status: 204, headers: corsHeaders(req) });
