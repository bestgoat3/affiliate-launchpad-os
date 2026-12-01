import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { Aurora, Logo, Pill } from '@/components/ui';
import { one, q } from '@/lib/db';
import { brand } from '@/lib/settings';
import { headers } from 'next/headers';
import { classifySource } from '@/lib/sources';
import { ownHosts } from '@/lib/tracking';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

// Branded bridge page per partner and offer: key points, disclosure, and a tracked button.
export default async function Bridge({ params, searchParams }: { params: Promise<{ offer: string; partner: string }>; searchParams: Promise<Record<string, string>> }) {
  const { offer, partner } = await params;
  const sp = await searchParams;
  const h = await headers();
  const source = classifySource({ utmSource: sp.utm_source, src: sp.src, ua: h.get('user-agent'), referrer: h.get('referer'), ownHosts: ownHosts() });
  const r = await one(`select o.id offer_id, o.name, o.vertical, o.key_points, o.disclosure, o.conversion_event, p.id partner_id, p.display_name
    from offers o join partners p on p.slug=$2 where o.slug=$1 and o.visible and p.status='active' and (p.offer_access is null or p.offer_access ? o.id::text)`, [offer.toLowerCase(), partner.toLowerCase()]);
  if (!r) notFound();
  after(() => q(`insert into page_events(partner_id, offer_id, kind, source, page) values ($1,$2,'view',$3,'bridge')`, [r.partner_id, r.offer_id, source]).catch(() => undefined));
  const b = await brand();
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <Aurora dense />
      <main className="w-full max-w-lg">
        <div className="mb-6 flex justify-center"><Logo name={b.name} /></div>
        <article className="card">
          <div className="flex items-center justify-between"><span className="label">{r.vertical}</span><Pill>Shared by {r.display_name}</Pill></div>
          <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight">{r.name}</h1>
          <ul className="mt-5 space-y-2.5">{(r.key_points ?? []).map((k: string) => <li key={k} className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />{k}</li>)}</ul>
          <a href={`/o/${offer}/${partner}/go?src=${source}`} className="btn-primary mt-7 w-full" rel="nofollow sponsored">Continue to {r.name}</a>
          <p className="mt-5 text-xs leading-relaxed text-muted"><b>Disclosure:</b> {r.display_name} may earn a commission if you sign up through this page. {r.disclosure} Offers, terms, and eligibility are set by the provider. Not financial advice.</p>
        </article>
      </main>
    </div>
  );
}
