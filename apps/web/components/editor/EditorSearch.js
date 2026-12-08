'use client';
// Editor search (Ctrl+K / ⌘K): a box at the top of the side menu. While you type, the
// results replace the tabs below it: any tab, setting or action, found by a few words in
// English or Spanish ("dirección", "fuente", "idioma"…). A field is highlighted after the jump.
// To make something easier to find: add words to SECTION_WORDS, FIELD_WORDS or GROUP_WORDS.
import { forwardRef, useEffect, useMemo, useState } from 'react';
import { Search, CornerDownLeft, Settings2, X } from 'lucide-react';
import { profileFields, settingsFields, designGroups } from '@otrelink/core';
import { sections } from '@/sections';
import { SEO_SETTING_KEYS } from '@/sections/SeoSection';
import { cx } from '../ui';

const SECTION_WORDS = {
  links: 'blocks bloques enlaces botones agregar añadir contenido faq texto imagen video catalogo menu productos',
  profile: 'perfil nombre foto avatar bio biografia redes sociales social icons instagram whatsapp tiktok facebook',
  today: 'hoy ubicacion location abierto cerrado open closed agotado sold out food truck lugar',
  variables: 'variables constantes valores reutilizar repetidos globales tasa precio telefono {{',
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

/**
 * Search box + results. `children` (the tabs) show while the box is empty.
 * The parent focuses it through the ref (Ctrl+K).
 */
const EditorSearch = forwardRef(function EditorSearch({ go, actions, shortcut, onDone, autoFocus, children }, inputRef) {
  const index = useMemo(buildIndex, []);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [listEl, setListEl] = useState(null);

  const actionItems = useMemo(() => actions.map((a) => ({ ...a, kind: 'action', key: `a:${a.id}`, hay: norm(`${a.label} ${a.words}`), nlabel: norm(a.label) })), [actions]);
  const q = norm(query);
  const results = useMemo(() => (q
    ? [...search(index, q), ...actionItems.filter((a) => q.split(/\s+/).every((t) => a.hay.includes(t)))]
    : []), [index, actionItems, q]);

  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => { listEl?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active, listEl]);

  const clear = () => { setQuery(''); onDone?.(); };
  const choose = (it) => {
    if (!it) return;
    setQuery('');
    inputRef?.current?.blur();
    onDone?.();
    if (it.kind === 'action') return it.run();
    go(it.section);
    if (it.kind === 'field') revealField(it.label);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); clear(); e.currentTarget.blur(); }
  };

  return (
    <>
      <div className="px-4 pt-4 pb-2 shrink-0">
        <div className="flex items-center gap-2 h-9 px-3 rounded-xl border border-line bg-panel focus-within:border-accent">
          <Search size={15} className="text-muted shrink-0" />
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} autoFocus={autoFocus}
            placeholder="Search" aria-label="Search tabs, settings and actions" role="combobox" aria-expanded={Boolean(q)}
            aria-controls="ol-search-list" aria-activedescendant={q && results[active] ? `ol-search-${active}` : undefined}
            className="flex-1 min-w-0 bg-transparent outline-none text-sm" />
          {query
            ? <button type="button" onClick={() => { clear(); inputRef?.current?.focus(); }} aria-label="Clear search" className="text-muted hover:text-ink cursor-pointer"><X size={14} /></button>
            : shortcut && <kbd className="text-[10px] font-semibold text-muted border border-line rounded px-1 py-px shrink-0">{shortcut}</kbd>}
        </div>
      </div>
      {q ? (
        <ul id="ol-search-list" ref={setListEl} role="listbox" aria-label="Search results" className="ol-thin-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 space-y-0.5">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No results for “{query}”</li>}
          {results.map((it, i) => {
            const Icon = it.icon || Settings2;
            return (
              <li key={it.key} id={`ol-search-${i}`} data-i={i} role="option" aria-selected={i === active}
                onMouseMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(it)}
                className={cx('flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer text-sm', i === active ? 'bg-accent-soft text-accent-ink' : 'text-ink hover:bg-panel/60')}>
                <Icon size={16} className={cx('shrink-0', i !== active && 'text-muted')} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium truncate">{it.label}</span>
                  <span className="block text-[11px] text-muted truncate">{it.kind === 'action' ? it.hint : it.kind === 'section' ? 'Tab' : it.context}</span>
                </span>
                {i === active && <CornerDownLeft size={13} className="shrink-0" />}
              </li>
            );
          })}
        </ul>
      ) : children}
    </>
  );
});

export default EditorSearch;
