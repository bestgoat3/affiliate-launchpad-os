'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';

/* Friendly controls for admin Settings. Every control posts plain form fields the server action
   validates again (lib/settings-form.ts); nothing here is trusted on its own. */

type TierRow = { key: number; name: string; perk: string; dollars: string };

const dollarsToNumber = (v: string) => { const n = Number(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY; };

/** Tiers as an editable table: Name, Perk, Lifetime earnings needed ($). Sorted by threshold. */
export function TiersEditor({ initial }: { initial: { name: string; perk: string; dollars: string }[] }) {
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState<TierRow[]>(() =>
    [...initial].sort((a, b) => dollarsToNumber(a.dollars) - dollarsToNumber(b.dollars)).map((r, i) => ({ ...r, key: i })));
  const update = (key: number, patch: Partial<TierRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const sortRows = () => setRows((rs) => [...rs].sort((a, b) => dollarsToNumber(a.dollars) - dollarsToNumber(b.dollars)));
  const add = () => setRows((rs) => [...rs, { key: nextKey.current++, name: '', perk: '', dollars: '' }]);
  const remove = (key: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs));
  return (
    <div className="space-y-3">
      <input type="hidden" name="tiers_present" value="1" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2 pr-2 font-medium">Tier name</th>
              <th className="pb-2 pr-2 font-medium">Perk creators get</th>
              <th className="pb-2 pr-2 font-medium">Lifetime earnings needed</th>
              <th className="pb-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className="align-top">
                <td className="py-1 pr-2"><input name="tier_name" aria-label={`Tier ${i + 1} name`} className="input" required maxLength={60} value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} /></td>
                <td className="py-1 pr-2"><input name="tier_perk" aria-label={`Tier ${i + 1} perk`} className="input" maxLength={200} value={r.perk} onChange={(e) => update(r.key, { perk: e.target.value })} /></td>
                <td className="py-1 pr-2">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>
                    <input name="tier_dollars" aria-label={`Tier ${i + 1} lifetime earnings needed in dollars`} className="input pl-7 tabular-nums" inputMode="decimal" required placeholder="0" value={r.dollars} onChange={(e) => update(r.key, { dollars: e.target.value })} onBlur={sortRows} />
                  </div>
                </td>
                <td className="py-1"><button type="button" className="btn-ghost btn-sm" onClick={() => remove(r.key)} disabled={rows.length <= 1} aria-label={`Remove tier ${r.name || i + 1}`}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn-ghost btn-sm" onClick={add}>+ Add a tier</button>
      <p className="text-xs text-muted">Earnings are what the creator has earned in total (after your cut). The first tier must start at $0. Tiers re-sort by amount automatically.</p>
    </div>
  );
}

const WEIGHT_LABELS: { key: string; label: string; hint: string }[] = [
  { key: 'audience', label: 'Audience size', hint: 'Total followers across their socials' },
  { key: 'engagement', label: 'Engagement', hint: 'Average views compared to followers' },
  { key: 'niche_fit', label: 'Niche fit', hint: 'Their niche matches your fit niches' },
  { key: 'experience', label: 'Affiliate experience', hint: 'Have they done affiliate before' },
  { key: 'commitment', label: 'Time commitment', hint: 'Hours a week they can give' },
  { key: 'completeness', label: 'Complete application', hint: 'They filled in every field' },
];

/** Labelled weight inputs with a live total (must be 100) plus tag lists. */
export function ScoringEditor({ weights, fitNiches, bannedNiches, bannedCountries }: { weights: Record<string, number>; fitNiches: string[]; bannedNiches: string[]; bannedCountries: string[] }) {
  const [w, setW] = useState<Record<string, string>>(() => Object.fromEntries(WEIGHT_LABELS.map(({ key }) => [key, String(weights?.[key] ?? 0)])));
  const total = useMemo(() => WEIGHT_LABELS.reduce((t, { key }) => t + (Number(w[key]) || 0), 0), [w]);
  const firstRef = useRef<HTMLInputElement>(null);
  const ok = total === 100;
  useEffect(() => { firstRef.current?.setCustomValidity(ok ? '' : `The weights add up to ${total}. They must add up to exactly 100.`); }, [ok, total]);
  return (
    <div className="space-y-4">
      <input type="hidden" name="scoring_present" value="1" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WEIGHT_LABELS.map(({ key, label, hint }, i) => (
          <label key={key} className="block">
            <span className="mb-1.5 block text-sm font-medium">{label}</span>
            <input ref={i === 0 ? firstRef : undefined} name={`score_w_${key}`} type="number" min={0} max={100} step={1} required className="input tabular-nums" value={w[key]} onChange={(e) => setW((x) => ({ ...x, [key]: e.target.value }))} />
            <span className="mt-1 block text-xs text-muted">{hint}</span>
          </label>
        ))}
      </div>
      <div aria-live="polite" className={`rounded-xl border px-3.5 py-2 text-sm font-medium ${ok ? 'border-aqua bg-aqua/30 text-good' : 'border-peach bg-peach/40 text-warn'}`}>
        Total: <span className="tabular-nums">{total}</span> / 100 {ok ? '(good)' : total > 100 ? `(take away ${total - 100})` : `(add ${100 - total} more)`}
      </div>
      <TagInput name="score_fit_niches" label="Fit niches" hint="Applicants whose niche mentions one of these score higher." initial={fitNiches} placeholder="e.g. personal finance" />
      <TagInput name="score_banned_niches" label="Banned niches" hint="Applicants whose niche mentions one of these get flagged for you to review." initial={bannedNiches} placeholder="e.g. gambling" />
      <TagInput name="score_banned_countries" label="Banned countries" hint="Applicants from these countries get flagged. Type the country as applicants write it, e.g. Canada." initial={bannedCountries} placeholder="e.g. Canada" />
    </div>
  );
}

/** Type a word and press Enter or comma to add it; click x to remove. Posts as one comma-separated field. */
export function TagInput({ name, label, hint, initial, placeholder }: { name: string; label: string; hint?: string; initial: string[]; placeholder?: string }) {
  const [tags, setTags] = useState<string[]>(() => (initial ?? []).filter(Boolean));
  const [draft, setDraft] = useState('');
  const addFrom = (raw: string) => {
    const parts = raw.split(',').map((x) => x.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean);
    if (parts.length) setTags((t) => [...t, ...parts.filter((p, i) => !t.includes(p) && parts.indexOf(p) === i)]);
    setDraft('');
  };
  // A word typed but not yet "added" still counts when the form is saved.
  const posted = [...tags, ...draft.split(',').map((x) => x.trim().toLowerCase()).filter((x) => x && !tags.includes(x))].join(', ');
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={posted} />
      <div className="flex min-h-[44px] flex-wrap items-center gap-1.5 rounded-xl border border-line/15 bg-card/80 px-2 py-1.5 focus-within:border-uv focus-within:ring-2 focus-within:ring-uv/20">
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-iris/40 px-2.5 py-1 text-[13px]">
            {t}
            <button type="button" className="rounded-full px-1 leading-none text-muted hover:text-fg" aria-label={`Remove ${t}`} onClick={() => setTags((x) => x.filter((y) => y !== t))}>×</button>
          </span>
        ))}
        <input
          aria-label={`Add to ${label}`}
          className="min-w-[140px] flex-1 bg-transparent px-1.5 py-1 text-[15px] text-fg placeholder:text-muted/70 focus:outline-none"
          value={draft}
          placeholder={tags.length ? 'Add another…' : placeholder}
          onChange={(e) => (e.target.value.includes(',') ? addFrom(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); addFrom(draft); }
            else if (e.key === 'Backspace' && !draft && tags.length) setTags((x) => x.slice(0, -1));
          }}
          onBlur={() => draft.trim() && addFrom(draft)}
        />
      </div>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </div>
  );
}

/** Sticky save bar. Also opens any collapsed section that holds a field the browser rejects, so the message is visible. */
export function SaveBar() {
  const ref = useRef<HTMLDivElement>(null);
  const { pending } = useFormStatus();
  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form) return;
    const onInvalid = (e: Event) => { const d = (e.target as HTMLElement).closest('details'); if (d && !d.open) d.open = true; };
    form.addEventListener('invalid', onInvalid, true);
    return () => form.removeEventListener('invalid', onInvalid, true);
  }, []);
  return (
    <div ref={ref} className="sticky bottom-0 z-20 -mx-1 mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/15 bg-bg/95 px-4 py-3 shadow-glass backdrop-blur">
      <span className="text-sm text-muted">Changes apply only after you press Save. Nothing is saved if a section has a mistake.</span>
      <button className="btn-primary" disabled={pending} aria-busy={pending}>{pending ? 'Saving…' : 'Save settings'}</button>
    </div>
  );
}
