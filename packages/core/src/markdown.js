// A public page as Markdown (served at /<slug>.md): the same content as the page in plain
// text, for AI assistants and tools that read Markdown better than a web app.
// Interactive blocks (surveys, reviews, notifications, share…) are left out.

import { socialHref, socials } from './socials.js';
import { htmlToText } from './seo.js';
import { formatMoney, salePrice } from './blocks/catalog.js';
import { WEEKDAYS } from './booking.js';

const WORDS = {
  en: { socials: 'Social profiles', contact: 'Contact', phone: 'Phone', today: 'Today', products: 'Products',
    events: 'Events', services: 'Services', route: 'Route', faq: 'FAQ', made: 'Page made with Otrelink',
    days: Object.fromEntries(WEEKDAYS.map((d) => [d.value, d.label])) },
  es: { socials: 'Redes sociales', contact: 'Contacto', phone: 'Teléfono', today: 'Hoy', products: 'Productos',
    events: 'Eventos', services: 'Servicios', route: 'Ruta', faq: 'Preguntas frecuentes', made: 'Página hecha con Otrelink',
    days: { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' } },
};

const line = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Text that may itself use the page's mini Markdown (**bold**, [links](…)): kept as is.
const para = (s) => String(s ?? '').replace(/\r/g, '').trim();
const link = (label, url) => (/^(https?:|mailto:|tel:)/i.test(String(url || '')) ? `[${line(label) || url}](${url})` : line(label));
const range = (a, b) => [a, b].filter(Boolean).join('–');

/**
 * @param {object} page  public page, already in the language shown
 * @param {{ url: string, lang: string }} opts
 * @returns {string} Markdown
 */
export function pageMarkdown(page, { url, lang = 'en' } = {}) {
  const w = WORDS[lang] || WORDS.en;
  const p = page.profile || {};
  const out = [`# ${line(p.title || `@${page.slug}`)}`, ''];
  if (url) out.push(`> ${url}`, '');
  if (p.bio) out.push(para(p.bio), '');

  const add = (...lines) => out.push(...lines.filter((l) => l !== null && l !== undefined), '');
  const blocksMd = (blocks, depth) => {
    for (const b of blocks || []) {
      if (b.enabled === false) continue;
      const d = b.data || {};
      const h = '#'.repeat(Math.min(6, 2 + depth));
      switch (b.type) {
        case 'header': if (d.text) add(`${h} ${line(d.text)}`); break;
        case 'text': if (d.text) add(para(d.text)); break;
        case 'link': if (d.url) add(`- ${link(d.title, d.url)}${d.subtitle ? ` — ${line(d.subtitle)}` : ''}`); break;
        case 'copy': if (d.text) add(`${d.title ? `**${line(d.title)}:** ` : ''}\`${line(d.text)}\``); break;
        case 'collection':
          if (d.title) add(`${h} ${line(d.title)}`);
          if (d.description) add(para(d.description));
          blocksMd(b.children, depth + 1);
          break;
        case 'image': if (d.image) add(`![${line(d.alt || d.caption)}](${d.image})`, d.caption ? `*${line(d.caption)}*` : null); break;
        case 'banner':
          add(d.title ? `${h} ${line(d.title)}` : null, d.eyebrow ? `*${line(d.eyebrow)}*` : null, d.text ? para(d.text) : null,
            d.url ? link(d.buttonLabel || d.title, d.url) : null);
          break;
        case 'gallery': for (const it of d.items || []) if (it.image) add(`![${line(it.caption)}](${it.image})`); break;
        case 'pdf': if (d.file) add(`- ${link(d.title || 'PDF', d.file)}${d.description ? ` — ${line(d.description)}` : ''}`); break;
        case 'video': case 'music': if (d.url) add(`- ${link(d.title || d.url, d.url)}`); break;
        case 'html': { const t = htmlToText(d.html); if (t) add(d.title ? `${h} ${line(d.title)}` : null, t); break; }
        case 'code': if (d.code) add(`\`\`\`${d.filename ? ` ${line(d.filename)}` : ''}`, String(d.code).slice(0, 5000), '```'); break;
        case 'map': if (d.address) add(`${d.title ? `**${line(d.title)}:** ` : '📍 '}${line(d.address)}`); break;
        case 'contact':
          add(`${h} ${w.contact}`,
            d.email ? `- Email: ${link(d.email, `mailto:${d.email}`)}` : null,
            d.phone ? `- ${w.phone}: ${link(d.phone, `tel:${String(d.phone).replace(/[^\d+]/g, '')}`)}` : null,
            d.whatsapp ? `- WhatsApp: ${link(d.whatsapp, `https://wa.me/${String(d.whatsapp).replace(/\D/g, '')}`)}` : null);
          break;
        case 'vcard':
          add(`${h} ${line(d.name || d.label || w.contact)}`, ...[d.role, d.org].filter(Boolean).map((x) => `- ${line(x)}`),
            d.phone ? `- ${w.phone}: ${line(d.phone)}` : null, d.email ? `- Email: ${line(d.email)}` : null,
            d.website ? `- ${link(d.website, d.website)}` : null, d.address ? `- 📍 ${line(d.address)}` : null, d.note ? para(d.note) : null);
          break;
        case 'catalog': {
          const items = (d.products || []).filter((x) => x.name);
          if (!items.length) break;
          add(`${h} ${line(d.title || d.buttonLabel || w.products)}`, d.description ? para(d.description) : null);
          add(...items.map((x) => {
            const price = Number(x.price) ? ` — ${formatMoney(salePrice(x), d)}` : '';
            return `- **${line(x.name)}**${price}${x.description ? `: ${line(x.description)}` : ''}`;
          }));
          break;
        }
        case 'events': {
          const items = (d.events || []).filter((x) => x.title);
          if (!items.length) break;
          add(`${h} ${line(d.title || w.events)}`, ...items.map((x) => `- **${line(x.title)}** — ${range(x.date, x.endDate)}${x.allDay ? '' : ` ${range(x.from, x.to)}`}`
            + `${x.location ? ` · ${line(x.location)}` : ''}${x.description ? `: ${line(x.description)}` : ''}`));
          break;
        }
        case 'route': {
          const stops = (d.stops || []).filter((x) => x.place);
          if (!stops.length) break;
          add(`${h} ${line(d.title || w.route)}`, ...stops.map((x) => `- ${w.days[x.day] || x.day}: ${line(x.place)}${x.address ? ` (${line(x.address)})` : ''} ${range(x.from, x.to)}`.trim()));
          break;
        }
        case 'location': {
          const t = page.today || {};
          if (t.place || t.address) add(`${h} ${line(d.title || w.today)}`, `📍 ${[t.place, t.address].filter(Boolean).map(line).join(' — ')}`);
          break;
        }
        case 'booking': {
          const items = (d.services || []).filter((x) => x.name);
          if (!items.length) break;
          add(`${h} ${line(d.buttonLabel || w.services)}`, d.description ? para(d.description) : null,
            ...items.map((x) => `- **${line(x.name)}**${x.price ? ` — ${line(x.price)}` : ''}${x.description ? `: ${line(x.description)}` : ''}`));
          break;
        }
        case 'faq': {
          const items = (d.items || []).filter((x) => x.question && x.answer);
          if (!items.length) break;
          add(`${h} ${line(d.title || w.faq)}`);
          for (const x of items) add(`${'#'.repeat(Math.min(6, 3 + depth))} ${line(x.question)}`, para(x.answer));
          break;
        }
        default: break; // interactive blocks: nothing to read
      }
    }
  };
  blocksMd(page.blocks, 0);

  const links = (page.socials || [])
    .map((s) => ({ href: socialHref(s.platform, s.url), name: socials.get?.(s.platform)?.label || s.platform }))
    .filter((s) => s.href);
  if (links.length) add(`## ${w.socials}`, ...links.map((s) => `- ${link(s.name, s.href)}`));

  out.push('---', `${w.made}`);
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
