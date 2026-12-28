/*
 * Otrelink DB Worker — writes from the public site straight to MongoDB, without Render.
 *
 * The public page (Cloudflare Pages Functions, functions/api/public/*) calls the Durable
 * Object "main" through the DB binding. The object keeps its MongoDB connections open
 * while it is alive and handles:
 *   POST /track          a visit or a click (same event documents the app writes)
 *   /api/public/…        the rest of the public API — reviews, surveys, orders, bookings,
 *                        loyalty cards, notifications, reports, invoices, Explore, sitemap —
 *                        running the same route files as Render (routes.js)
 * Render keeps the dashboard and everything the owner edits.
 */
import { DurableObject } from 'cloudflare:workers';
import { MongoClient } from 'mongodb';
import { deviceFromUA, osFromUA, browserFromUA, referrerHost, cleanVisit } from '../../apps/web/lib/analytics.js';
import { getDb } from '../../apps/web/lib/db/index.js';
import { runRoute } from './routes.js';

// The public page treats these two as "ask Render instead" (functions/api/public/[[path]].js).
const unavailable = () => new Response(JSON.stringify({ error: 'database_unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json', 'X-Otrelink-Fallback': '1' } });
const unhandled = () => new Response(JSON.stringify({ error: 'not_handled' }), { status: 404, headers: { 'Content-Type': 'application/json', 'X-Otrelink-Fallback': '1' } });

const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), {
  status, headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
});

export class Database extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.dbPromise = null;
    this.pagesSeen = new Map(); // pageId → { ok, until }: avoids a lookup on every visit
    this.hits = new Map(); // ip → { n, reset }: 120 events a minute per visitor, like the API
  }

  /** Connects the first time and reuses the connection while the object stays alive. */
  db() {
    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        if (!this.env.MONGODB_URI) throw new Error('MONGODB_URI secret is missing');
        const client = new MongoClient(this.env.MONGODB_URI, {
          maxPoolSize: 1, minPoolSize: 0, serverSelectionTimeoutMS: 5000, maxIdleTimeMS: 20000,
        });
        await client.connect();
        return client.db(this.env.MONGODB_DB || 'otrelink');
      })();
      this.dbPromise.catch(() => { this.dbPromise = null; }); // retried on the next request
    }
    return this.dbPromise;
  }

  limited(ip) {
    const now = Date.now();
    const h = this.hits.get(ip);
    if (!h || h.reset < now) { this.hits.set(ip, { n: 1, reset: now + 60e3 }); return false; }
    return ++h.n > 120;
  }

  async pageExists(db, pageId) {
    const known = this.pagesSeen.get(pageId);
    if (known && known.until > Date.now()) return known.ok;
    const ok = Boolean(await db.collection('pages').findOne({ _id: pageId }, { projection: { _id: 1 } }));
    if (this.pagesSeen.size > 5000) this.pagesSeen.clear();
    this.pagesSeen.set(pageId, { ok, until: Date.now() + 10 * 60e3 });
    return ok;
  }

  // Same rules as apps/web/app/api/public/track/route.js.
  async track(request) {
    const ip = request.headers.get('x-visitor-ip') || '';
    if (ip && this.limited(ip)) return json(429, { error: 'too_many_requests' });
    let body;
    try { body = JSON.parse(await request.text()); } catch { return json(400, { error: 'invalid_json' }); }
    const type = body.type === 'click' ? 'click' : body.type === 'view' ? 'view' : null;
    const pageId = String(body.pageId || '').slice(0, 64);
    if (!type || !pageId) return json(400);
    const ua = request.headers.get('x-visitor-ua') || '';
    const device = deviceFromUA(ua);
    if (device === 'bot') return json(204);
    const db = await this.db();
    if (!(await this.pageExists(db, pageId))) return json(404);
    const event = {
      pageId,
      type,
      target: type === 'click' ? String(body.target || '').slice(0, 80) : undefined,
      referrer: type === 'view' ? referrerHost(String(body.referrer || '')) : undefined,
      visitor: String(body.visitor || '').slice(0, 40) || undefined,
      device,
      os: osFromUA(ua),
      browser: browserFromUA(ua),
      country: (request.headers.get('x-visitor-country') || '').slice(0, 2).toUpperCase() || undefined,
      ...cleanVisit(body),
    };
    for (const k of Object.keys(event)) if (event[k] === undefined) delete event[k];
    await db.collection('events').insertOne({ ...event, ts: new Date() });
    return json(204);
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    try {
      if (request.method === 'POST' && pathname === '/track') return await this.track(request);
      if (pathname.startsWith('/api/public/')) {
        // Can't reach the database: say so, and the public page sends the request to Render.
        try { await getDb(); } catch (err) {
          console.error('[otrelink-db] database unavailable', err?.message || err);
          return unavailable();
        }
        // An error from here on is answered as an error (500), never sent to Render again:
        // the request may already have written something (an order, a booking).
        try {
          return (await runRoute(request)) || unhandled();
        } catch (err) {
          console.error('[otrelink-db]', request.method, pathname, err?.message || err);
          return json(500, { error: 'internal_error' });
        }
      }
      return json(404, { error: 'not_found' });
    } catch (err) {
      console.error('[otrelink-db]', pathname, err?.message || err);
      return unavailable();
    }
  }
}

// The Worker itself answers nothing public: only the public page reaches the object.
export default {
  async fetch() {
    return new Response('Otrelink DB Worker', { status: 404 });
  },
};
