'use client';
// SEO tab: score and checklist, how the page looks in Google and WhatsApp, the business
// info (core/business.js) and the search & sharing settings. Everything is computed from the
// draft, so the score and the previews change as you type.
import { useMemo } from 'react';
import { CheckCircle2, Circle, AlertTriangle } from 'lucide-react';
import { settingsFields, businessFields, seoReport } from '@otrelink/core';
import { Panel, cx } from '@/components/ui';
import FieldList from '@/components/fields/FieldList';

/** Settings shown in this tab instead of Settings (see SettingsSection). */
export const SEO_SETTING_KEYS = ['seoTitle', 'seoDescription', 'ogImage', 'noIndex', ...businessFields.map((f) => f.key)];
const searchFields = settingsFields.filter((f) => ['seoTitle', 'seoDescription', 'ogImage', 'noIndex'].includes(f.key))
  .map((f) => (f.key === 'seoTitle' ? { ...f, help: 'Leave it empty to use “Name · Category in City” from the Business info.' }
    : f.key === 'seoDescription' ? { ...f, help: 'Leave it empty to use your bio. Say what you offer and where, in one or two sentences.' } : f));

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function ScoreRing({ score }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? 'var(--color-teal)' : score >= 50 ? '#f59e0b' : 'var(--color-danger)';
  return (
    <div className="relative size-24 shrink-0" role="img" aria-label={`SEO score ${score} out of 100`}>
      <svg viewBox="0 0 80 80" className="size-24 -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="7" className="text-line" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: 'stroke-dashoffset .4s' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="font-display text-2xl font-bold tabular-nums">{score}</span>
      </div>
    </div>
  );
}

function GooglePreview({ url, title, description }) {
  const [host, ...path] = url.replace(/^https?:\/\//, '').split('/');
  return (
    <div className="rounded-2xl border border-line p-4 bg-white text-left" style={{ fontFamily: 'Arial, sans-serif' }}>
      <p className="text-[12px] text-[#202124] truncate">{host}<span className="text-[#4d5156]">{path.length ? ` › ${path.join(' › ')}` : ''}</span></p>
      <p className="text-[18px] leading-snug text-[#1a0dab] mt-1 line-clamp-1">{cut(title, 65)}</p>
      <p className="text-[13px] leading-snug text-[#4d5156] mt-1 line-clamp-2">{description ? cut(description, 160) : <em>No description</em>}</p>
    </div>
  );
}

function WhatsAppPreview({ url, title, description, image }) {
  return (
    <div className="rounded-2xl bg-[#e7ffdb] p-1.5 max-w-sm">
      <div className="rounded-xl overflow-hidden bg-[#f0f0f0]">
        {image && <img src={image} alt="" className="w-full aspect-[1.91/1] object-cover" />}
        <div className="px-3 py-2">
          <p className="text-[13px] font-semibold text-[#111b21] line-clamp-2">{title}</p>
          {description && <p className="text-[12px] text-[#667781] line-clamp-2 mt-0.5">{description}</p>}
          <p className="text-[11px] text-[#667781] mt-1">{url.replace(/^https?:\/\//, '').split('/')[0]}</p>
        </div>
      </div>
    </div>
  );
}

export default function SeoSection({ ed }) {
  const { page, set } = ed;
  const report = useMemo(() => seoReport(page), [page]);
  const url = `${ed.pageUrl}/${page.slug}`;
  const image = page.settings?.ogImage || page.profile?.avatar || '';
  const setSetting = (k, v) => set((p) => ({ ...p, settings: { ...p.settings, [k]: v } }), `settings:${k}`);
  const todo = report.checks.filter((c) => !c.ok);
  const done = report.checks.filter((c) => c.ok);

  return (
    <div className="space-y-5">
      <Panel title="Search score" description="How well Google and AI assistants (ChatGPT, Perplexity, Gemini…) can understand and recommend your page.">
        {report.blocked ? (
          <div className="flex gap-3 items-start rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 p-4 text-sm">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" /><p>{report.blocked}</p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-5 sm:items-center">
            <ScoreRing score={report.score} />
            <p className="text-sm text-muted">
              {report.score >= 80 ? 'Great: your page is ready to be found.' : report.score >= 50 ? 'Good start. Each item below adds points.' : 'Your page is hard to find. Start with the items at the top.'}
              {' '}Saved changes reach search engines automatically.
            </p>
          </div>
        )}
        <ul className="mt-5 divide-y divide-line/70">
          {[...todo.sort((a, b) => b.weight - a.weight), ...done].map((c) => (
            <li key={c.id} className="flex gap-3 py-2.5 text-sm">
              {c.ok ? <CheckCircle2 size={18} className="text-teal shrink-0 mt-0.5" /> : <Circle size={18} className="text-muted shrink-0 mt-0.5" />}
              <div className="min-w-0 flex-1">
                <p className={cx('font-semibold', c.ok && 'text-muted font-medium')}>{c.label}</p>
                {!c.ok && <p className="text-muted mt-0.5">{c.tip}</p>}
              </div>
              <span className="text-xs text-muted tabular-nums shrink-0">{c.ok ? `+${c.weight}` : `${c.weight}`}</span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Preview" description="How your page looks in a Google result and when you share the link.">
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <div><p className="text-xs font-semibold text-muted mb-2">Google</p><GooglePreview url={url} title={report.title} description={report.description} /></div>
          <div><p className="text-xs font-semibold text-muted mb-2">WhatsApp, iMessage, Facebook…</p><WhatsAppPreview url={url} title={report.title} description={report.description} image={image} /></div>
        </div>
      </Panel>

      <Panel title="Business info" description="Who is behind this page and where. Search engines and AI assistants use it for local searches; it is not shown on your page.">
        <FieldList fields={businessFields} values={page.settings} onChange={setSetting} />
      </Panel>

      <Panel title="Search & sharing">
        <FieldList fields={searchFields} values={page.settings} onChange={setSetting} />
      </Panel>
    </div>
  );
}
