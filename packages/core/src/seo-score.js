// SEO score (dashboard → SEO): a 0–100 score and a checklist of what to improve so search
// engines and AI assistants understand and recommend a page. Each check has a weight; the
// score is the sum of the weights of the checks that pass.
// To add a check: add an entry to CHECKS ({ id, weight, label, test(ctx) → true | 'tip' }).

import { flattenBlocks } from './tree.js';
import { businessOf, pageTitle, pageDescription } from './business.js';
import { isThinPage } from './seo.js';
import { pageLanguage } from './translate.js';
import { applyVariables } from './variables.js';

const len = (s) => String(s || '').trim().length;

const CHECKS = [
  { id: 'name', weight: 10, label: 'Page name',
    test: ({ page }) => (len(page.profile?.title) && page.profile.title.trim().toLowerCase() !== `@${page.slug}` ? true
      : 'Write your real name or business name as the title in Profile (not “@username”).') },
  { id: 'title', weight: 10, label: 'Search title length',
    test: ({ title }) => (len(title) >= 25 && len(title) <= 65 ? true
      : len(title) < 25 ? `Your search title has ${len(title)} characters: aim for 25–65. Fill in the Business info (category and city) or write an SEO title.`
        : `Your search title has ${len(title)} characters: Google cuts it after about 65.`) },
  { id: 'description', weight: 12, label: 'Description',
    test: ({ desc }) => (len(desc) >= 70 && len(desc) <= 200 ? true
      : !len(desc) ? 'Add an SEO description (or a bio): say what you offer and where, in one or two sentences.'
        : len(desc) < 70 ? `Your description has ${len(desc)} characters: aim for 70–160, with what you offer and where.`
          : `Your description has ${len(desc)} characters: Google shows about 160.`) },
  { id: 'image', weight: 6, label: 'Picture',
    test: ({ page }) => (page.profile?.avatar || page.settings?.ogImage ? true : 'Add a profile picture or a sharing image: it shows in Google, WhatsApp and AI answers.') },
  { id: 'type', weight: 10, label: 'Business info',
    test: ({ biz }) => (biz.type ? true : 'Say what this page is about in Business info: a person, a brand or a local business.') },
  { id: 'place', weight: 10, label: 'Location',
    test: ({ biz }) => (biz.city || biz.area ? true : 'Add your city or the area you serve: it is how people find you in local searches (“food truck in Orlando”).') },
  { id: 'faq', weight: 12, label: 'Frequently asked questions',
    test: ({ faqs }) => (faqs >= 3 ? true
      : `${faqs ? `You have ${faqs} question${faqs === 1 ? '' : 's'}` : 'Add an FAQ block'}: 3 or more real questions (prices, hours, delivery…) help AI assistants answer about you.`) },
  { id: 'content', weight: 8, label: 'Enough content',
    test: ({ blocks, page }) => (blocks.length >= 4 && len(page.profile?.bio) >= 20 ? true
      : 'Add a bio and at least 4 blocks (links, text, FAQ, contact…): pages with more content rank better.') },
  { id: 'contact', weight: 8, label: 'Contact',
    test: ({ blocks, page }) => (blocks.some((b) => ['contact', 'vcard'].includes(b.type))
      || (page.socials || []).some((s) => ['email', 'phone', 'whatsapp'].includes(s.platform)) ? true
      : 'Add a Contact block or an email / WhatsApp icon so people (and AI assistants) know how to reach you.') },
  { id: 'socials', weight: 6, label: 'Social profiles',
    test: ({ page }) => ((page.socials || []).some((s) => !['email', 'phone', 'whatsapp'].includes(s.platform)) ? true
      : 'Add your Instagram, Facebook, TikTok… icons: they confirm to search engines that your page is the real you.') },
  { id: 'alt', weight: 4, label: 'Image descriptions',
    test: ({ blocks }) => {
      const missing = blocks.filter((b) => b.type === 'image' && b.data?.image && !len(b.data?.alt)).length;
      return missing ? `${missing} image${missing === 1 ? '' : 's'} without a description (Alt text): add one in each Image block.` : true;
    } },
  { id: 'language', weight: 4, label: 'Second language',
    test: ({ page }) => (page.settings?.translateButton ? true
      : `Optional: turn on the second language in Settings to also reach people who search in ${pageLanguage(page) === 'es' ? 'English' : 'Spanish'}.`) },
];

/**
 * @param {object} page  dashboard page
 * @returns {{ score: number, blocked: string, title: string, description: string,
 *            checks: { id, label, weight, ok, tip }[] }}
 *   `blocked`: why search engines won't list the page at all ('' when they can).
 */
export function seoReport(rawPage) {
  // Scored as visitors see it: with the {{variables}} filled in.
  const page = applyVariables(rawPage);
  const lang = pageLanguage(page);
  const blocks = flattenBlocks(page.blocks || []).filter((b) => b.enabled !== false);
  const ctx = {
    page, blocks, biz: businessOf(page),
    title: pageTitle(page, lang), desc: pageDescription(page),
    faqs: blocks.filter((b) => b.type === 'faq').reduce((n, b) => n + (b.data?.items || []).filter((q) => len(q.question) && len(q.answer)).length, 0),
  };
  const checks = CHECKS.map((c) => {
    const r = c.test(ctx);
    return { id: c.id, label: c.label, weight: c.weight, ok: r === true, tip: r === true ? '' : r };
  });
  const s = page.settings || {};
  const blocked = s.published === false ? 'This page is not public (Settings → Page is public).'
    : s.noIndex ? '“Hide from search engines” is on, so Google and AI assistants won’t list this page.'
      : s.sensitive ? 'Pages with the sensitive content warning are not listed by search engines.'
        : isThinPage(page) ? 'This page still looks empty (“@username” title and few blocks), so it is hidden from search engines until you fill it in.'
          : '';
  const score = blocked ? 0 : checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0);
  return { score, blocked, title: ctx.title, description: ctx.desc, checks };
}
