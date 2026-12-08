'use client';
// Variables tab: values written once and used anywhere on the page as {{name}}
// (core/variables.js). Renaming a variable also renames every {{name}} that uses it.
import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Copy, Check, AlertTriangle } from 'lucide-react';
import { uid, variableKey, variableUsage, renameVariableRefs, MAX_VARIABLES, VARIABLE_KEY } from '@otrelink/core';
import { Panel, Button, Input, Textarea, IconButton, cx } from '@/components/ui';

function CopyRef({ name }) {
  const [done, setDone] = useState(false);
  return (
    <IconButton label={`Copy {{${name}}}`} disabled={!name} onClick={async () => {
      try { await navigator.clipboard.writeText(`{{${name}}}`); setDone(true); setTimeout(() => setDone(false), 1200); } catch { /* no clipboard */ }
    }}>{done ? <Check size={16} className="text-teal" /> : <Copy size={16} />}</IconButton>
  );
}

function VariableRow({ v, uses, taken, onKey, onRename, onValue, onRemove, autoFocus }) {
  // Name when the box got focus: on blur, {{old}} → {{new}} in the whole page.
  const before = useRef(v.key);
  const [error, setError] = useState('');
  const commit = () => {
    const from = before.current;
    const to = v.key;
    if (!VARIABLE_KEY.test(to) || taken(to, v.id)) {
      setError(!to ? 'A name is required.' : taken(to, v.id) ? `“${to}” already exists.` : 'Start with a letter; use letters, numbers and _.');
      onKey(from); // back to the last good name
      return;
    }
    setError('');
    if (from && from !== to) onRename(from, to);
    before.current = to;
  };
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-start">
        <div className="sm:w-56 shrink-0">
          <div className="flex items-center h-10 rounded-xl border border-line bg-panel focus-within:border-accent overflow-hidden">
            <span className="pl-3 text-sm text-muted font-mono">{'{{'}</span>
            <input value={v.key} autoFocus={autoFocus} aria-label="Variable name" spellCheck={false}
              onFocus={() => { before.current = v.key; }} onBlur={commit}
              onChange={(e) => onKey(variableKey(e.target.value))}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              className="flex-1 min-w-0 h-full bg-transparent outline-none text-sm font-mono px-0.5" />
            <span className="pr-3 text-sm text-muted font-mono">{'}}'}</span>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          {v.value.includes('\n') || v.value.length > 60
            ? <Textarea value={v.value} onChange={(e) => onValue(e.target.value)} aria-label={`Value of ${v.key}`} maxLength={2000} className="min-h-20" />
            : <Input value={v.value} onChange={(e) => onValue(e.target.value)} aria-label={`Value of ${v.key}`} maxLength={2000} placeholder="Value" />}
        </div>
        <div className="flex gap-1 shrink-0">
          <CopyRef name={v.key} />
          <IconButton label="Delete variable" onClick={onRemove}><Trash2 size={16} /></IconButton>
        </div>
      </div>
      <p className={cx('text-xs mt-1.5', error ? 'text-danger' : 'text-muted')}>
        {error || (uses ? `Used ${uses} time${uses === 1 ? '' : 's'} on this page.` : 'Not used yet: paste {{' + v.key + '}} in any text, link or HTML block.')}
      </p>
    </li>
  );
}

export default function VariablesSection({ ed }) {
  const { page, set } = ed;
  const list = page.variables || [];
  const usage = useMemo(() => variableUsage(page), [page]);
  const [fresh, setFresh] = useState('');

  const setList = (fn, key) => set((p) => ({ ...p, variables: fn(p.variables || []) }), key);
  const update = (id, patch, key) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)), key);
  const taken = (key, id) => list.some((x) => x.key === key && x.id !== id);
  const add = (key = '') => {
    let name = key || 'variable';
    for (let n = 2; list.some((x) => x.key === name); n++) name = `${key || 'variable'}_${n}`;
    const id = uid('v');
    setList((l) => [...l, { id, key: name, value: '' }]);
    setFresh(id);
  };
  const remove = (v) => {
    const uses = usage.used[v.key] || 0;
    if (uses && !window.confirm(`{{${v.key}}} is used ${uses} time${uses === 1 ? '' : 's'}. Delete it anyway? Those places will show “{{${v.key}}}”.`)) return;
    setList((l) => l.filter((x) => x.id !== v.id));
  };

  return (
    <div className="space-y-5">
      <Panel title="Variables"
        description="Write a value once and use it anywhere on this page as {{name}}: titles, texts, links, FAQ answers, SEO texts, social links and HTML blocks. Change it here and every place updates."
        actions={<Button size="sm" onClick={() => add()} disabled={list.length >= MAX_VARIABLES}><Plus size={15} /> Add</Button>}>
        {list.length ? (
          <ul className="divide-y divide-line/70">
            {list.map((v) => (
              <VariableRow key={v.id} v={v} uses={usage.used[v.key] || 0} taken={taken} autoFocus={v.id === fresh}
                onKey={(key) => update(v.id, { key }, `var-key:${v.id}`)}
                onValue={(value) => update(v.id, { value }, `var-value:${v.id}`)}
                onRename={(from, to) => set((p) => renameVariableRefs(p, from, to))}
                onRemove={() => remove(v)} />
            ))}
          </ul>
        ) : (
          <div className="text-center py-6">
            <p className="text-sm text-muted mb-3">No variables yet. Good candidates: a price or exchange rate, a phone number, opening hours, an address.</p>
            <Button size="sm" onClick={() => add()}><Plus size={15} /> Add your first variable</Button>
          </div>
        )}
      </Panel>

      {usage.missing.length > 0 && (
        <Panel title="Variables that don't exist">
          <div className="flex gap-3 items-start rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 p-4 text-sm mb-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <p>Your page uses these names, but they are not defined, so visitors see them as written. Create them or fix the spelling.</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {usage.missing.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => add(variableKey(k))} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line bg-panel text-[13px] font-mono hover:border-ink/30 cursor-pointer">
                  <Plus size={13} /> {`{{${k}}}`}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="How to use them">
        <ul className="space-y-2 text-sm text-muted">
          <li>In a text: <code className="font-mono text-ink">Today's rate: {'{{tasa}}'} Bs</code></li>
          <li>In a link: <code className="font-mono text-ink">https://wa.me/{'{{whatsapp}}'}</code></li>
          <li>In an HTML block: <code className="font-mono text-ink">{'{{tasa}}'}</code> in the HTML or CSS, or <code className="font-mono text-ink">olVars.tasa</code> in the JavaScript (always text: use <code className="font-mono text-ink">Number(olVars.tasa)</code> for numbers).</li>
          <li>Renaming a variable renames it everywhere. Names use lowercase letters, numbers and _.</li>
          <li>Values are the same in both languages; to change a value per language, use two variables.</li>
        </ul>
      </Panel>
    </div>
  );
}
