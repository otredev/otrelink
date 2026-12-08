// Page variables ("Variables" tab): values written once and used anywhere on the page as
// {{name}} — titles, texts, links, FAQ answers, SEO texts, social links and HTML blocks.
// Changing a value in the tab updates every place that uses it.
//
//   page.variables = [{ id, key, value }]   key: lowercase letters, digits and _ (starts with a letter)
//
// Variables are replaced when the page is shown (displayPage), never in the saved data, and
// every replaced value goes through the same check as if it had been typed in that field
// (a link must still be a safe link, an email an email…). HTML blocks also get them as the
// object `olVars` in their JavaScript (blocks/html.js).

import { blockTypes, commonBlockFields } from './blocks/index.js';
import { fieldTypes } from './fields.js';
import { profileFields, settingsFields, sanitizeSocials } from './page.js';
import { localizePage } from './translate.js';
import { uid } from './util/html.js';

export const MAX_VARIABLES = 100;
export const VARIABLE_KEY = /^[a-z][a-z0-9_]{0,39}$/;
// {{ name }} — spaces inside the braces are allowed, letters in any case.
const REF = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,39})\s*\}\}/g;
export const hasVariableRef = (s) => typeof s === 'string' && s.includes('{{') && new RegExp(REF.source).test(s);

/** "Tasa del día" → "tasa_del_dia" (what the name box turns typing into). */
export function variableKey(name) {
  return String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, '').replace(/_+/g, '_').slice(0, 40);
}

/** Clean list of variables: valid, unique keys; values up to 2000 characters. */
export function sanitizeVariables(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const v of list) {
    if (!v || typeof v !== 'object' || out.length >= MAX_VARIABLES) continue;
    const key = String(v.key || '').trim().toLowerCase();
    if (!VARIABLE_KEY.test(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({ id: String(v.id || '').slice(0, 40) || uid('v'), key, value: String(v.value ?? '').replace(/\r\n?/g, '\n').slice(0, 2000) });
  }
  return out;
}

/** { key: value } for a page. */
export function variablesOf(page) {
  const map = {};
  for (const v of page?.variables || []) if (VARIABLE_KEY.test(v?.key || '')) map[v.key] = String(v.value ?? '');
  return map;
}

/** A text with its {{name}} replaced. Unknown names stay as they are (so they show up). */
export function fillVariables(text, vars) {
  if (typeof text !== 'string' || !text.includes('{{')) return text;
  return text.replace(REF, (m, name) => (Object.hasOwn(vars, name.toLowerCase()) ? vars[name.toLowerCase()] : m));
}

// Replace in the fields of one form (block data, profile, settings…), then check each
// changed value with its field type, exactly like a value typed in the dashboard.
function fillFields(fields, data, vars) {
  if (!data || typeof data !== 'object') return data;
  let out = data;
  for (const f of fields || []) {
    const v = data[f.key];
    let next = v;
    if (typeof v === 'string' && v.includes('{{')) {
      const filled = fillVariables(v, vars);
      if (filled !== v) next = fieldTypes[f.type]?.sanitize ? fieldTypes[f.type].sanitize(filled, f) : filled;
    } else if (Array.isArray(v) && Array.isArray(f.fields)) {
      const items = v.map((item) => fillFields(f.fields, item, vars));
      if (items.some((it, i) => it !== v[i])) next = items;
    }
    if (next !== v) {
      if (out === data) out = { ...data };
      out[f.key] = next;
    }
  }
  return out;
}

function fillBlocks(blocks, vars) {
  return (blocks || []).map((b) => {
    const mod = blockTypes.get(b.type);
    const data = mod ? fillFields(mod.fields, b.data, vars) : b.data;
    const options = fillFields(commonBlockFields, b.options, vars);
    const children = Array.isArray(b.children) ? fillBlocks(b.children, vars) : b.children;
    return data === b.data && options === b.options && children === b.children ? b : { ...b, data, options, children };
  });
}

/** The page with every {{name}} replaced by its value. */
export function applyVariables(page) {
  const vars = variablesOf(page);
  if (!page || !Object.keys(vars).length) return page;
  const socials = (page.socials || []).map((s) => (typeof s.url === 'string' && s.url.includes('{{') ? { ...s, url: fillVariables(s.url, vars) } : s));
  return {
    ...page,
    profile: fillFields(profileFields, page.profile, vars),
    settings: fillFields(settingsFields, page.settings, vars),
    socials: sanitizeSocials(socials),
    blocks: fillBlocks(page.blocks, vars),
  };
}

/** The page as visitors see it: in `lang` (second language) and with its variables filled in. */
export const displayPage = (page, lang) => applyVariables(localizePage(page, lang));

// ── Dashboard helpers ───────────────────────────────────────

// Every text of the page that can hold {{name}} (blocks, profile, settings, socials, translations).
function eachText(page, fn) {
  const walk = (v) => {
    if (typeof v === 'string') fn(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk([page?.profile, page?.settings, page?.socials, page?.blocks, page?.translations]);
}

/** How many times each name is used: { used: { key: n }, missing: [names used but not defined] }. */
export function variableUsage(page) {
  const defined = variablesOf(page);
  const used = {};
  const missing = new Set();
  eachText(page, (s) => {
    if (!s.includes('{{')) return;
    for (const [, name] of s.matchAll(REF)) {
      const k = name.toLowerCase();
      used[k] = (used[k] || 0) + 1;
      if (!Object.hasOwn(defined, k)) missing.add(k);
    }
  });
  return { used, missing: [...missing] };
}

/** The page with {{from}} changed to {{to}} everywhere (renaming a variable). */
export function renameVariableRefs(page, from, to) {
  if (!from || !to || from === to) return page;
  const re = new RegExp(`\\{\\{\\s*${from.replace(/[^a-z0-9_]/gi, '')}\\s*\\}\\}`, 'gi');
  const walk = (v) => {
    if (typeof v === 'string') return v.includes('{{') ? v.replace(re, `{{${to}}}`) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return {
    ...page,
    profile: walk(page.profile), settings: walk(page.settings), socials: walk(page.socials),
    blocks: walk(page.blocks), translations: walk(page.translations),
  };
}
