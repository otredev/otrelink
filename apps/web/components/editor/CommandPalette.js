'use client';
// Ctrl+K / ⌘K search in the editor: jump to any tab, setting or action by typing a few
// words, in English or Spanish ("dirección", "fuente", "idioma"…). Fields are found by their
// label and highlighted after the jump.
// To make something easier to find: add words to SECTION_WORDS, FIELD_WORDS or GROUP_WORDS.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, Settings2 } from 'lucide-react';
import { profileFields, settingsFields, designGroups } from '@otrelink/core';
import { sections } from '@/sections';
import { SEO_SETTING_KEYS } from '@/sections/SeoSection';
import { cx } from '../ui';

const SECTION_WORDS = {
  links: 'blocks bloques enlaces botones agregar añadir contenido faq texto imagen video catalogo menu productos',
  profile: 'perfil nombre foto avatar bio biografia redes sociales social icons instagram whatsapp tiktok facebook',
  today: 'hoy ubicacion location abierto cerrado open closed agotado sold out food truck lugar',
  seo: 'google buscadores busqueda search posicionamiento puntaje score descripcion titulo ficha negocio business direccion ciudad categoria ia ai chatgpt aeo geo compartir share vista previa preview',
  templates: 'plantillas diseño design',
  theme: 'tema temas colores colors',
  wallpaper: 'fondo background imagen gradiente degradado',
  style: 'estilo botones buttons tipografia fuentes fonts letras colores animaciones animations css',
  orders: 'pedidos ordenes ventas compras sales',
  invoices: 'facturas billing',
  agenda: 'citas reservas bookings appointments calendario calendar',
  reviews: 'opiniones reseñas comentarios estrellas stars',
  loyalty: 'fidelidad sellos stamps tarjeta card puntos clientes',
  notify: 'notificaciones push suscriptores subscribers avisos',
  responses: 'respuestas encuestas surveys formularios forms',
  analytics: 'estadisticas analiticas visitas visits clics clicks metricas stats ia ai chatgpt',
  settings: 'ajustes configuracion usuario username url enlace link qr idioma language traduccion publicar publish eliminar delete borrar exportar export importar import',
};

const FIELD_WORDS = {
  title: 'nombre titulo', bio: 'biografia descripcion', avatar: 'foto imagen perfil logo', verified: 'verificado insignia badge',
  published: 'publicar publica visible', language: 'idioma', translateButton: 'segundo idioma traduccion ingles español',
  navMenu: 'menu navegacion', seoTitle: 'titulo google', seoDescription: 'descripcion meta google', ogImage: 'imagen compartir whatsapp share',
  noIndex: 'ocultar buscadores google', hideFooter: 'pie de pagina', explore: 'explorar', noSelect: 'copiar seleccionar',
  noRightClick: 'clic derecho', sensitive: 'sensible advertencia', bizType: 'tipo negocio persona empresa marca',
  bizCategory: 'categoria rubro', bizJob: 'profesion oficio', bizCity: 'ciudad', bizRegion: 'estado region provincia',
  bizCountry: 'pais', bizArea: 'zona area servicio cobertura', bizAddress: 'direccion calle', bizPostal: 'codigo postal',
  bizPrice: 'precio precios rango',
};

const GROUP_WORDS = {
  buttons: 'botones', typography: 'tipografia fuentes letras', header: 'encabezado avatar redes',
  surfaces: 'tarjetas colores', layout: 'animacion espacio ancho', advanced: 'css personalizado',
};

export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function buildIndex() {
  const sectionOf = (id) => sections.find((s) => s.id === id);
  const items = sections.map((s) => ({ kind: 'section', key: `s:${s.id}`, section: s.id, label: s.label, context: s.group, icon: s.icon, words: SECTION_WORDS[s.id] || '' }));
  const field = (f, section, context, extra = '') => ({ kind: 'field', key: `f:${section}:${f.key}`, section, label: f.label, context, icon: sectionOf(section)?.icon, words: `${FIELD_WORDS[f.key] || ''} ${extra}` });
  for (const f of profileFields) items.push(field(f, 'profile', 'Profile'));
  for (const f of settingsFields) {
    const seo = SEO_SETTING_KEYS.includes(f.key);
    items.push(field(f, seo ? 'seo' : 'settings', seo ? (f.key.startsWith('biz') ? 'SEO · Business info' : 'SEO · Search & sharing') : 'Settings'));
  }
  for (const g of designGroups) for (const f of g.fields) items.push(field(f, 'style', `Style · ${g.label}`, GROUP_WORDS[g.id] || ''));
  return items.map((it) => ({ ...it, hay: norm(`${it.label} ${it.context} ${it.words}`), nlabel: norm(it.label) }));
}

function search(index, query) {
  const q = norm(query);
  if (!q) return index.filter((it) => it.kind === 'section');
  const tokens = q.split(/\s+/);
  return index
    .filter((it) => tokens.every((t) => it.hay.includes(t)))
    .map((it) => ({ it, score: (it.nlabel.startsWith(q) ? 4 : it.nlabel.includes(q) ? 3 : 1) + (it.kind === 'section' ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 40)
    .map((r) => r.it);
}

/** After a jump: scroll to the field with this label and flash it. */
export function revealField(label) {
  const target = norm(label);
  let tries = 0;
  const look = () => {
    const el = [...document.querySelectorAll('main label')].find((l) => norm(l.textContent).startsWith(target));
    if (!el) { if (++tries < 10) setTimeout(look, 60); return; }
    const box = el.parentElement || el;
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.getElementById(el.htmlFor)?.focus({ preventScroll: true });
    box.classList.add('ol-found');
    setTimeout(() => box.classList.remove('ol-found'), 1600);
  };
  setTimeout(look, 30);
}

export default function CommandPalette({ open, onClose, go, actions }) {
  const index = useMemo(buildIndex, []);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const actionItems = useMemo(() => actions.map((a) => ({ ...a, kind: 'action', key: `a:${a.id}`, hay: norm(`${a.label} ${a.words}`), nlabel: norm(a.label) })), [actions]);
  const results = useMemo(() => {
    const q = norm(query);
    const acts = q ? actionItems.filter((a) => q.split(/\s+/).every((t) => a.hay.includes(t))) : actionItems;
    return [...search(index, query), ...acts];
  }, [index, actionItems, query]);

  useEffect(() => { if (open) { setQuery(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 0); } }, [open]);
  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  if (!open) return null;

  const choose = (it) => {
    if (!it) return;
    onClose();
    if (it.kind === 'action') return it.run();
    go(it.section);
    if (it.kind === 'field') revealField(it.label);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-ink/30 backdrop-blur-[2px] flex items-start justify-center p-3 pt-[12vh]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search the editor" className="w-full max-w-lg rounded-3xl bg-panel border border-line shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 border-b border-line/70">
          <Search size={18} className="text-muted shrink-0" />
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey}
            placeholder="Search tabs, settings and actions…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="ol-cmdk-list"
            aria-activedescendant={results[active] ? `ol-cmdk-${active}` : undefined}
            className="flex-1 h-14 bg-transparent outline-none text-[15px] min-w-0" />
          <kbd className="hidden sm:inline text-[11px] text-muted border border-line rounded-md px-1.5 py-0.5">Esc</kbd>
        </div>
        <ul id="ol-cmdk-list" ref={listRef} role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto overscroll-contain p-2">
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">No results for “{query}”</li>}
          {results.map((it, i) => {
            const Icon = it.icon || Settings2;
            return (
              <li key={it.key} id={`ol-cmdk-${i}`} data-i={i} role="option" aria-selected={i === active}
                onMouseMove={() => setActive(i)} onClick={() => choose(it)}
                className={cx('flex items-center gap-3 px-3 h-11 rounded-xl cursor-pointer text-sm', i === active ? 'bg-accent-soft text-accent-ink' : 'text-ink')}>
                <Icon size={16} className={cx('shrink-0', i === active ? '' : 'text-muted')} />
                <span className="font-medium truncate">{it.label}</span>
                <span className="ml-auto text-xs text-muted truncate">{it.kind === 'action' ? it.hint : it.kind === 'section' ? 'Tab' : it.context}</span>
                {i === active && <CornerDownLeft size={14} className="shrink-0" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

