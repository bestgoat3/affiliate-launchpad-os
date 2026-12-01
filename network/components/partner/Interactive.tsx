'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import QRCode from 'qrcode';
import { IconCheck, IconLink, IconQr, IconShield, IconTarget } from './Icons';

const fmtUsd = (cents: number) => '$' + Math.round(cents / 100).toLocaleString('en-US');

/** Goal tracker: recomputes the clicks and conversions needed per day as you type. Saves through the server action. */
export function GoalTracker({ action, goalCents, earnedCents, avgConvCents, cvr, daysLeft }:
  { action: (fd: FormData) => void | Promise<void>; goalCents: number; earnedCents: number; avgConvCents: number; cvr: number; daysLeft: number }) {
  const [raw, setRaw] = useState(goalCents ? String(goalCents / 100) : '');
  const g = Math.round((Number(raw.replace(/[$,\s]/g, '')) || 0) * 100);
  const remaining = Math.max(0, g - earnedCents);
  const avg = avgConvCents || 0;
  const rate = cvr > 0 ? cvr : 0.02;
  const convDay = avg ? remaining / avg / daysLeft : 0;
  const clicksDay = convDay / rate;
  const p = g > 0 ? Math.min(100, (earnedCents / g) * 100) : 0;
  return (
    <div>
      {g > 0 ? (
        <>
          <div className="flex items-baseline justify-between"><span className="num text-2xl font-semibold tracking-tight">{fmtUsd(earnedCents)}</span><span className="num text-sm text-muted">of {fmtUsd(g)}</span></div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line/10" role="progressbar" aria-label="Goal progress" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-uv to-[#9C7BFF] transition-[width] duration-500" style={{ width: `${p}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2" aria-live="polite">
            <div className="rounded-[12px] bg-line/[.04] p-3"><div className="label">Clicks / day</div><div className="num mt-1 text-xl font-semibold">{remaining === 0 ? '—' : avg ? Math.ceil(clicksDay).toLocaleString('en-US') : '…'}</div></div>
            <div className="rounded-[12px] bg-line/[.04] p-3"><div className="label">Conv. / day</div><div className="num mt-1 text-xl font-semibold">{remaining === 0 ? '—' : avg ? convDay.toFixed(1) : '…'}</div></div>
          </div>
          <p className="mt-3 text-[13px] text-muted">{remaining === 0 ? 'Goal hit. Raise the bar?' : avg ? `For the next ${daysLeft} days, at your ${(rate * 100).toFixed(1)}% conversion rate.` : 'Your first conversion unlocks the daily plan.'}</p>
        </>
      ) : <p className="text-sm text-muted">Type a number. We’ll turn it into the clicks you need each day.</p>}
      <form action={action} className="mt-4 flex gap-2">
        <label className="sr-only" htmlFor="goal">Monthly goal in dollars</label>
        <div className="relative flex-1">
          <IconTarget size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input id="goal" name="goal" className="input pl-9" inputMode="decimal" placeholder="1,000" value={raw} onChange={(e) => setRaw(e.target.value)} />
        </div>
        <button className="btn-dark btn-sm">{goalCents ? 'Update' : 'Set goal'}</button>
      </form>
    </div>
  );
}

function slugify(s: string) { return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40); }
const PRESETS = ['TikTok bio', 'IG story', 'IG bio', 'YouTube description', 'Email', 'Live'];

/** Link builder with an instant preview of the tracked URL and its QR code. */
export function LinkBuilder({ action, offers, base, partnerSlug, error }:
  { action: (fd: FormData) => void | Promise<void>; offers: { id: string; slug: string; name: string }[]; base: string; partnerSlug: string; error?: string }) {
  const [offerId, setOfferId] = useState(offers[0]?.id ?? '');
  const [label, setLabel] = useState('');
  const [qr, setQr] = useState('');
  const offer = offers.find((o) => o.id === offerId);
  const sub = slugify(label);
  const preview = offer ? `${base}/${partnerSlug}/${offer.slug}${sub ? '/' + sub : ''}` : '';
  useEffect(() => {
    let live = true;
    if (!preview) { setQr(''); return; }
    const t = setTimeout(() => { QRCode.toDataURL(preview, { margin: 1, width: 200, color: { dark: '#0E0B1A', light: '#FFFFFF' } }).then((d) => live && setQr(d)).catch(() => undefined); }, 150);
    return () => { live = false; clearTimeout(t); };
  }, [preview]);
  return (
    <form action={action} className="grid gap-5 lg:grid-cols-[1fr_auto]">
      <div className="min-w-0 space-y-4">
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Offer</span>
          <select name="offer_id" className="input" value={offerId} onChange={(e) => setOfferId(e.target.value)}>{offers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        </label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Where will you post it?</span>
          <input name="label" className="input" required maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. TikTok bio" />
        </label>
        <div className="flex flex-wrap gap-1.5">{PRESETS.map((p) => <button type="button" key={p} onClick={() => setLabel(p)} className={`rounded-full border px-3 py-1 text-xs transition ${label === p ? 'border-uv bg-uv text-white' : 'border-line/15 bg-card/60 hover:border-uv/40'}`}>{p}</button>)}</div>
        <div className="rounded-[14px] border border-line/10 bg-line/[.03] p-3">
          <div className="label mb-1 flex items-center gap-1.5"><IconLink size={13} />Preview</div>
          <code className="block break-all text-[13px] leading-relaxed">{preview ? <>{preview.replace(/[^/]*$/, '')}<b className="text-uv">{preview.split('/').pop()}</b></> : 'Pick an offer'}</code>
          <p className="mt-2 text-[11px] text-muted">Every click on this link is tracked on its own, with its source.</p>
        </div>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <button className="btn-primary w-full sm:w-auto" disabled={!label.trim() || !offerId}>Create link</button>
      </div>
      <div className="hidden w-[184px] shrink-0 flex-col items-center gap-2 lg:flex">
        <div className="grid h-[184px] w-[184px] place-items-center rounded-[18px] border border-line/10 bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt="QR preview of the new link" width={160} height={160} /> : <IconQr size={40} className="text-muted" />}
        </div>
        <span className="text-[11px] text-muted">QR updates as you type</span>
      </div>
    </form>
  );
}

/** Copy, QR download and a click-through test that never records a click. */
export function LinkActions({ short, qr, fileName, code, test, deletable }:
  { short: string; qr: string; fileName: string; code: string; test: (code: string) => Promise<{ ok: boolean; host?: string; params?: string[]; reason?: string }>; deletable?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [res, setRes] = useState<null | { ok: boolean; host?: string; params?: string[]; reason?: string }>(null);
  const [pending, start] = useTransition();
  const label = useMemo(() => (copied ? 'Copied' : 'Copy link'), [copied]);
  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-dark btn-sm" aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(short); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } }}>
          {copied ? <IconCheck size={15} /> : <IconLink size={15} />}{label}
        </button>
        <a className="btn-ghost btn-sm" href={qr} download={fileName}><IconQr size={15} />QR</a>
        <button type="button" className="btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => setRes(await test(code)))}><IconShield size={15} />{pending ? 'Testing…' : 'Test'}</button>
        {deletable}
      </div>
      {res && (
        <p role="status" className={`rounded-[10px] px-3 py-1.5 text-xs ${res.ok ? 'bg-aqua/50 text-[#06463a]' : 'bg-peach/60 text-[#5f3200]'}`}>
          {res.ok ? <>Working. Sends visitors to <b>{res.host}</b> with your tracking attached, so every sale is credited to you. Test clicks are not counted.</> : res.reason}
        </p>
      )}
    </div>
  );
}
