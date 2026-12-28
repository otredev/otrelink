/*
 * Otrelink DB Worker — writes from the public site straight to MongoDB, without Render.
 *
 * The public page (Cloudflare Pages Functions, functions/api/public/*) calls the Durable
 * Object "main" through the DB binding. The object keeps one MongoDB connection open
 * while it is alive and handles:
 *   POST /track   a visit or a click (same event documents the app writes today)
 * More public endpoints move here phase by phase (reviews, surveys, orders, bookings…).
 * Render keeps the dashboard and everything the owner edits.
 */
import { DurableObject } from 'cloudflare:workers';
import { MongoClient } from 'mongodb';
import { deviceFromUA, osFromUA, browserFromUA, referrerHost, cleanVisit } from '../../apps/web/lib/analytics.js';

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
      return json(404, { error: 'not_found' });
    } catch (err) {
      console.error('[otrelink-db]', pathname, err?.message || err);
      return json(503, { error: 'database_unavailable' });
    }
  }
}

// The Worker itself answers nothing public: only the public page reaches the object.
export default {
  async fetch() {
    return new Response('Otrelink DB Worker', { status: 404 });
  },
};
