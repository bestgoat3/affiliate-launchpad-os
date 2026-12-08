'use client';
import SafeImg from '@/components/SafeImg';
import { useEffect, useMemo, useState } from 'react';
import CompanyLogo from '@/components/CompanyLogo';
import CopyButton from '@/components/CopyButton';
import { getMainLink } from '@/app/app/actions';

// Plain words for how the advertiser pays: per signup, per lead or per sale.
const payLabel = (t: string) => ({ CPA: 'paid per signup', CPL: 'paid per lead', CPS: 'paid per sale', REVSHARE: 'revenue share' } as Record<string, string>)[String(t ?? '').toUpperCase()] ?? t;

export interface ExplorerCompany { company: string; domain: string; actions: string[]; label: string; highCents: number }
export interface ExplorerOffer {
  id: string; name: string; vertical: string; payoutType: string; featured: boolean;
  upToCents: number; upToLabel: string; estimate: boolean;
  per1k: string | null; per1kHigh: number; per1kBasis: string | null;
  event: string; points: string[]; hooks: string[]; best: string[]; banned: string[]; rules: string; disclosure: string;
  companies: ExplorerCompany[];
  linkReady: boolean;
  link: { short: string; qr: string } | null;
}

type Sort = 'payout' | 'epc' | 'az';

function LogoStack({ companies, size = 30 }: { companies: ExplorerCompany[]; size?: number }) {
  const shown = companies.slice(0, 4);
  return (
    <div className="flex -space-x-2">
      {shown.map((c) => <CompanyLogo key={c.company} domain={c.domain} name={c.company} size={size} className="ring-2 ring-pearl dark:ring-ink" />)}
      {companies.length > shown.length && (
        <span className="grid place-items-center rounded-xl bg-card text-[11px] font-semibold text-muted ring-2 ring-pearl dark:ring-ink" style={{ width: size, height: size }}>+{companies.length - shown.length}</span>
      )}
    </div>
  );
}

function LinkBox({ o }: { o: ExplorerOffer }) {
  if (!o.linkReady) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-dashed border-line/20 px-3 py-2.5 text-sm text-muted" role="status">
        <span className="h-2 w-2 rounded-full bg-peach motion-safe:animate-pulse" aria-hidden /> Link being upgraded. We&apos;ll notify you when it&apos;s ready.
      </div>
    );
  }
  if (!o.link) {
    return <form action={getMainLink}><input type="hidden" name="offer_id" value={o.id} /><button className="btn-primary btn-sm">Get my link</button></form>;
  }
  return (
    <div className="flex items-center gap-3">
      <SafeImg src={o.link.qr} alt={`QR code for your ${o.name} link`} width={64} height={64} className="shrink-0 rounded-lg border border-line/10 bg-white p-1"
        fallback={<span aria-hidden className="block h-16 w-16 shrink-0 rounded-lg border border-line/10 bg-white" />} />
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line/10 bg-card/70 p-2 pl-3">
        <code className="min-w-0 flex-1 truncate text-sm">{o.link.short}</code>
        <CopyButton text={o.link.short} label="Copy link" />
      </div>
    </div>
  );
}

function Detail({ o }: { o: ExplorerOffer }) {
  return (
    <div className="mt-4 space-y-4 border-t border-line/10 pt-4">
      <LinkBox o={o} />
      {o.companies.length > 0 && (
        <div>
          <div className="label mb-1">Companies on this offer</div>
          <ul className="divide-y divide-line/10 rounded-2xl border border-line/10 bg-card/60 px-3">
            {o.companies.map((c) => (
              <li key={c.company} className="flex items-center gap-3 py-2.5">
                <CompanyLogo domain={c.domain} name={c.company} size={34} />
                <div className="min-w-0 flex-1"><div className="text-sm font-medium leading-tight">{c.company}</div><div className="truncate text-xs text-muted">{c.actions.join(' · ')}</div></div>
                <div className="shrink-0 text-right"><div className="num text-sm font-semibold">{c.label.replace(/^Est\. /, '').replace(/ per approval$/, '')}</div><div className="text-[10px] uppercase tracking-wider text-muted">your est.</div></div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm"><b>What counts:</b> {o.event}</p>
      {o.points.length > 0 && <ul className="space-y-1 text-sm text-muted">{o.points.map((p) => <li key={p}>— {p}</li>)}</ul>}
      <details className="rounded-xl border border-line/10 bg-card/50 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Hooks, rules and disclosure</summary>
        {o.hooks.length > 0 && <><div className="label mt-3">Hooks that work</div><ul className="mt-1 space-y-1">{o.hooks.map((h) => <li key={h} className="flex items-start justify-between gap-2"><span>“{h}”</span><CopyButton text={h} label="Copy" /></li>)}</ul></>}
        <div className="label mt-3">Best traffic</div><p>{o.best.join(', ') || '—'}</p>
        <div className="label mt-3">Not allowed</div><p>{o.banned.join(', ') || '—'}</p>
        <div className="label mt-3">Rules</div><p>{o.rules}</p>
        <div className="label mt-3">Required disclosure</div><p className="flex items-start justify-between gap-2"><span>“{o.disclosure}”</span><CopyButton text={o.disclosure} /></p>
      </details>
    </div>
  );
}

export default function OffersExplorer({ offers }: { offers: ExplorerOffer[] }) {
  const tabs = useMemo(() => ['All', ...Array.from(new Set(offers.map((o) => o.vertical))).sort()], [offers]);
  const [tab, setTab] = useState('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('payout');
  const [open, setOpen] = useState<string | null>(null);

  const featured = offers.filter((o) => o.featured).slice(0, 6);
  const list = useMemo(() => {
    const qy = query.trim().toLowerCase();
    const rows = offers.filter((o) => (tab === 'All' || o.vertical === tab)
      && (!qy || o.name.toLowerCase().includes(qy) || o.vertical.toLowerCase().includes(qy) || o.companies.some((c) => c.company.toLowerCase().includes(qy))));
    const by: Record<Sort, (a: ExplorerOffer, b: ExplorerOffer) => number> = {
      payout: (a, b) => b.upToCents - a.upToCents,
      epc: (a, b) => b.per1kHigh - a.per1kHigh,
      az: (a, b) => a.name.localeCompare(b.name),
    };
    return [...rows].sort((a, b) => Number(b.linkReady) - Number(a.linkReady) || by[sort](a, b));
  }, [offers, tab, query, sort]);

  // Scroll after the filters reset has rendered, so a featured offer hidden by a tab or search is in the DOM.
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  useEffect(() => {
    if (!scrollTo) return;
    document.getElementById(`offer-${scrollTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setScrollTo(null);
  }, [scrollTo, list]);

  return (
    <div className="min-w-0">
      {featured.length > 0 && (
        <section aria-label="Featured offers" className="-mx-4 mb-8 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
          <div className="flex snap-x snap-mandatory gap-4">
            {featured.map((o, i) => (
              <button key={o.id} type="button" onClick={() => { setTab('All'); setQuery(''); setOpen(o.id); setScrollTo(o.id); }}
                className={`group relative w-[78%] max-w-[340px] shrink-0 snap-start overflow-hidden rounded-3xl p-5 text-left transition-transform duration-300 motion-safe:hover:-translate-y-0.5 sm:w-[300px] ${i === 0 ? 'bg-ink text-pearl' : 'card'}`}>
                {i === 0 && <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-uv/40 blur-3xl" />}
                <div className="relative flex items-center justify-between"><span className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${i === 0 ? 'text-iris' : 'text-muted'}`}>{i === 0 ? 'Top pick' : o.vertical}</span><LogoStack companies={o.companies} size={28} /></div>
                <div className="relative mt-4 text-lg font-semibold leading-tight">{o.name}</div>
                {o.upToCents > 0 && <div className="relative mt-3 flex items-baseline gap-1"><span className={`text-xs ${i === 0 ? 'text-pearl/70' : 'text-muted'}`}>Up to</span><span className="num text-[30px] font-semibold tracking-[-0.03em]">{o.upToLabel}</span></div>}
                <div className={`relative mt-1 text-xs ${i === 0 ? 'text-pearl/70' : 'text-muted'}`}>{o.linkReady ? (o.per1k ? `Est. ${o.per1k} per 1,000 clicks` : 'Per approved action') : 'Link being upgraded'}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="sticky top-[64px] z-10 -mx-4 mb-5 space-y-3 bg-pearl/80 px-4 py-3 backdrop-blur-xl dark:bg-ink/80">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search offers or companies</span>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search offers or companies (e.g. Amex, LLC)" className="input w-full pl-9" />
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="input py-2">
              <option value="payout">Highest payout</option><option value="epc">Best per 1,000 clicks</option><option value="az">A–Z</option>
            </select>
          </label>
        </div>
        <div role="tablist" aria-label="Categories" className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {tabs.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => setTab(t)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${tab === t ? 'bg-ink text-pearl dark:bg-pearl dark:text-ink' : 'border border-line/15 bg-card/70 text-muted hover:text-fg'}`}>
              {t}{t !== 'All' && <span className="ml-1.5 text-xs opacity-60">{offers.filter((o) => o.vertical === t).length}</span>}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line/20 p-8 text-center text-sm text-muted">No offers match “{query}”.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((o) => {
            const isOpen = open === o.id;
            return (
              <article key={o.id} id={`offer-${o.id}`} className={`card min-w-0 scroll-mt-40 transition-shadow ${isOpen ? 'md:col-span-2 shadow-lift' : ''}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2"><LogoStack companies={o.companies} size={28} /><span className="label truncate">{o.vertical}</span></div>
                  {!o.linkReady && <span className="shrink-0 rounded-full bg-peach/50 px-2 py-0.5 text-[11px] font-medium text-fg">Link being upgraded</span>}
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <h2 className="min-w-0 text-[17px] font-semibold leading-snug [overflow-wrap:anywhere]">{o.name}</h2>
                  {o.upToCents > 0 && <div className="shrink-0 text-right"><div className="text-[11px] text-muted">Up to</div><div className="num text-[22px] font-semibold leading-none tracking-[-0.02em]">{o.upToLabel}</div></div>}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/[.07] pt-3">
                  <span className="min-w-0 text-xs text-muted">{o.per1k ? <>Est. <b className="num text-fg">{o.per1k}</b> / 1K clicks</> : (o.companies.length ? `${o.companies.length} compan${o.companies.length === 1 ? 'y' : 'ies'}` : '')}<span className="ml-1 opacity-70">{o.per1k || o.companies.length ? '· ' : ''}{payLabel(o.payoutType)}</span></span>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : o.id)} className="btn-ghost btn-sm shrink-0 whitespace-nowrap">{isOpen ? 'Close' : o.companies.length > 1 ? 'Companies' : 'Get link'}</button>
                </div>
                {isOpen && <Detail o={o} />}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
