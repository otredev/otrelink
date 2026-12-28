// The public API of apps/web, run inside the DB Worker: the very same route files Render
// runs (apps/web/app/api/public/*), so there is one version of each rule. Render keeps them
// too, as the fallback (see functions/api/public/[[path]].js).
// "@/…", "next/server", "next/headers" and "web-push" are mapped in wrangler.jsonc ("alias").
import * as reviews from '../../apps/web/app/api/public/reviews/route.js';
import * as reviewsEdit from '../../apps/web/app/api/public/reviews/edit/route.js';
import * as survey from '../../apps/web/app/api/public/survey/route.js';
import * as report from '../../apps/web/app/api/public/report/route.js';
import * as loyalty from '../../apps/web/app/api/public/loyalty/route.js';
import * as loyaltyCard from '../../apps/web/app/api/public/loyalty/[id]/route.js';
import * as notifySubscribe from '../../apps/web/app/api/public/notify/subscribe/route.js';
import * as notifyManage from '../../apps/web/app/api/public/notify/manage/route.js';
import * as notifyClick from '../../apps/web/app/api/public/notify/click/route.js';
import * as invoice from '../../apps/web/app/api/public/invoices/[id]/route.js';
import * as orders from '../../apps/web/app/api/public/orders/route.js';
import * as order from '../../apps/web/app/api/public/orders/[id]/route.js';
import * as booking from '../../apps/web/app/api/public/booking/route.js';
import * as bookingSlots from '../../apps/web/app/api/public/booking/slots/route.js';
import * as bookingCancel from '../../apps/web/app/api/public/booking/cancel/route.js';
import * as explore from '../../apps/web/app/api/public/explore/route.js';
import * as sitemap from '../../apps/web/app/api/public/sitemap/route.js';
import * as page from '../../apps/web/app/api/public/[slug]/route.js';

// [pattern after /api/public/, module]. ":id" / ":slug" become route params. First match wins.
const ROUTES = [
  ['reviews/edit', reviewsEdit], ['reviews', reviews],
  ['survey', survey],
  ['report', report],
  ['loyalty', loyalty], ['loyalty/:id', loyaltyCard],
  ['notify/subscribe', notifySubscribe], ['notify/manage', notifyManage], ['notify/click', notifyClick],
  ['invoices/:id', invoice],
  ['orders', orders], ['orders/:id', order],
  ['booking/slots', bookingSlots], ['booking/cancel', bookingCancel], ['booking', booking],
  ['explore', explore],
  ['sitemap', sitemap],
  [':slug', page],
];

/** The route for a path after /api/public/ → { mod, params } or null. */
export function findRoute(path) {
  const parts = path.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  for (const [pattern, mod] of ROUTES) {
    const want = pattern.split('/');
    if (want.length !== parts.length) continue;
    const params = {};
    if (want.every((w, i) => (w.startsWith(':') ? ((params[w.slice(1)] = parts[i]), true) : w === parts[i]))) return { mod, params };
  }
  return null;
}

/**
 * Run a public API request. `request.url` keeps the address the visitor used.
 * → Response, or null when this Worker doesn't handle that path or method.
 */
export async function runRoute(request) {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/api\/public\/(.+)$/);
  const route = m && findRoute(m[1]);
  const fn = route?.mod[request.method];
  if (!fn) return null;
  return fn(request, { params: Promise.resolve(route.params) });
}
