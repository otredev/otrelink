import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { sitemapPages } from '@/lib/public-lists';
import { handler, corsHeaders, rateLimit } from '@/lib/http';

// Pages for the public sitemap (functions/sitemap.xml.js on Cloudflare Pages):
// published, not marked sensitive, not "Hide from search engines", and whose owner
// isn't banned or unconfirmed, and that has been filled in (not the empty starter page). Worked out at most once an hour.
//   GET → { pages: [{ slug, updatedAt, title, description }] }  (also used by llms.txt)
export const GET = handler(async (req) => {
  await rateLimit(req, 'sitemap', 30, 60 * 1000);
  return NextResponse.json({ pages: await sitemapPages(await getDb()) }, { headers: { ...corsHeaders(req), 'Cache-Control': 'public, max-age=3600' } });
});

export const OPTIONS = (req) => new Response(null, { status: 204, headers: corsHeaders(req) });
