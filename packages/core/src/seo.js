// Search engines and AI assistants: structured data (schema.org JSON-LD), the plain text of
// HTML blocks, and which pages are too empty to be listed. Used by the Cloudflare Pages
// Function that serves each page (functions/[slug].js) and by the sitemap API.

import { flattenBlocks } from './tree.js';
import { socialHref } from './socials.js';
import { miniMarkdown } from './util/html.js';
import { businessOf, pageTitle, pageDescription } from './business.js';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Visible text of an HTML snippet: no tags, scripts or styles; whitespace collapsed. */
export function htmlToText(html, max = 5000) {
  return String(html || '')
    .replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#?\w+);/g, (m, e) => ENTITIES[e.toLowerCase()] ?? (/^#\d+$/.test(e) ? String.fromCodePoint(Number(e.slice(1))) : m))
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
    .slice(0, max);
}

/**
 * A page nobody has filled in yet: still the "@username" title (or none) and no more
 * than the starter blocks. Left out of the sitemap and marked noindex.
 * Works with a full page or with { slug, profile: { title }, blocks: [{ enabled }] }.
 */
export function isThinPage(page) {
  const title = String(page?.profile?.title || '').trim().toLowerCase();
  const untitled = !title || title === `@${String(page?.slug || '').toLowerCase()}`;
  const blocks = (page?.blocks || []).filter((b) => b && b.enabled !== false).length;
  return untitled && blocks <= 3;
}

// Links in "socials" that are a way to reach someone, not a profile (no sameAs).
const NOT_PROFILE = /^(mailto:|tel:|sms:)|^https?:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i;
const plain = (s, max) => htmlToText(miniMarkdown(String(s || '')), max).replace(/\n+/g, ' ');

/**
 * schema.org data for a public page (already in the language being shown).
 * ProfilePage → the business or person behind it (Person, Organization or a LocalBusiness
 * type from the business info: name, picture, social profiles, contact, place, hours)
 * + one FAQPage with every question of its FAQ blocks.
 * @returns {object|null} JSON-LD document
 */
export function pageJsonLd(page, { url, lang } = {}) {
  if (!page || !url) return null;
  const p = page.profile || {};
  const s = page.settings || {};
  const name = String(p.title || `@${page.slug}`).trim();
  const description = plain(p.bio, 500);
  const image = s.sensitive ? '' : (/^https:\/\//.test(p.avatar || '') ? p.avatar : '');
  const blocks = flattenBlocks(page.blocks || []).filter((b) => b.enabled !== false);

  const sameAs = [];
  let email = '';
  let telephone = '';
  for (const so of page.socials || []) {
    const href = socialHref(so.platform, so.url);
    if (so.platform === 'email') email ||= href.replace(/^mailto:/, '');
    else if (so.platform === 'phone') telephone ||= href.replace(/^tel:/, '');
    else if (/^https:\/\//i.test(href) && !NOT_PROFILE.test(href)) sameAs.push(href);
  }
  for (const b of blocks) {
    if (b.type !== 'contact') continue;
    email ||= String(b.data?.email || '').trim();
    telephone ||= String(b.data?.phone || b.data?.whatsapp || '').trim();
  }

  const biz = businessOf(page);
  const person = biz.type === 'person';
  const address = (biz.address || biz.city || biz.region || biz.country) ? {
    '@type': 'PostalAddress',
    ...(biz.address && { streetAddress: biz.address }),
    ...(biz.city && { addressLocality: biz.city }),
    ...(biz.region && { addressRegion: biz.region }),
    ...(biz.postal && { postalCode: biz.postal }),
    ...(biz.country && { addressCountry: biz.country }),
  } : null;
  // Opening hours: from the first Open / Closed block that uses weekly hours.
  const hours = biz.type === 'business' ? openingHours(blocks) : [];

  const entityId = `${url}#entity`;
  const entity = {
    '@type': person ? 'Person' : biz.category?.schema || 'Organization',
    '@id': entityId,
    name,
    url,
    ...(description && { description }),
    ...(image && (person ? { image } : { image, logo: image })),
    ...(biz.job && { jobTitle: biz.job }),
    ...(sameAs.length && { sameAs: [...new Set(sameAs)].slice(0, 30) }),
    ...(email && /^[^\s@]+@[^\s@]+$/.test(email) && { email }),
    ...(telephone && { telephone }),
    ...(address && { address }),
    ...(biz.area && { areaServed: biz.area }),
    ...(biz.price && { priceRange: biz.price }),
    ...(hours.length && { openingHoursSpecification: hours }),
  };
  const graph = [
    {
      '@type': 'ProfilePage',
      '@id': `${url}#page`,
      url,
      name: pageTitle(page, lang),
      ...(pageDescription(page) && { description: plain(pageDescription(page), 500) }),
      ...(lang && { inLanguage: lang }),
      mainEntity: { '@id': entityId },
    },
    entity,
  ];

  const questions = blocks
    .filter((b) => b.type === 'faq')
    .flatMap((b) => b.data?.items || [])
    .map((q) => ({ q: plain(q.question, 300), a: plain(q.answer, 2000) }))
    .filter((q) => q.q && q.a)
    .slice(0, 50);
  if (questions.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      url,
      ...(lang && { inLanguage: lang }),
      mainEntity: questions.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

function openingHours(blocks) {
  const status = blocks.find((b) => b.type === 'status' && (b.data?.source || 'hours') === 'hours' && (b.data?.hours || []).length);
  return (status?.data?.hours || [])
    .filter((h) => DAYS[h.day] && /^\d{1,2}:\d{2}$/.test(h.from || '') && /^\d{1,2}:\d{2}$/.test(h.to || ''))
    .slice(0, 21)
    .map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${DAYS[h.day]}`, opens: h.from, closes: h.to }));
}

/** JSON-LD ready to go inside <script type="application/ld+json">. */
export const jsonLdScript = (data) => (data ? JSON.stringify(data).replace(/</g, '\\u003c') : '');
