import { requirePartner } from '@/lib/auth';
import SafeImg from '@/components/SafeImg';
import { offerCatalog, partnerLinks } from '@/lib/partner-data';
import { linkUrls } from '@/lib/links';
import CopyButton from '@/components/CopyButton';
import { addSubLink, deleteSubLink, saveSocials, testLink } from '../../actions';
import SocialsFields from '@/components/SocialsFields';
import { normalizeSocials } from '@/lib/socials';
import { asPartner } from '@/lib/db';
import { appUrl, linkBase } from '@/lib/settings';
import { Header, Panel, EmptyState } from '@/components/partner/Kit';
import { LinkBuilder, LinkActions } from '@/components/partner/Interactive';
import { IconEye, IconLink } from '@/components/partner/Icons';
import ConfirmDeleteButton from '@/lib/partner-confirm-delete';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Links' };
const ERR: Record<string, string> = { label: 'Give the link a name, like “TikTok bio”.', offer: 'Pick an offer you have access to.' };

export default async function Links({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const [cat, links, base] = await Promise.all([offerCatalog(partner.id), partnerLinks(partner.id), linkBase()]);
  // QR images come from ./qr (not inline data URLs): see the note in app/app/(shell)/links/qr/route.ts.
  const rows = await Promise.all(links.map(async (l: any) => {
    const u = await linkUrls(partner.slug, l.offer_slug, l.sub_slug, l.code);
    return { ...l, ...u, qr: `/app/links/qr?link=${encodeURIComponent(l.id)}` };
  }));
  const me = await asPartner(partner.id, async (t) => (await t.query(`select socials, avatar_url from partners`))[0]);
  const profileUrl = `${appUrl()}/c/${partner.slug}`;
  // Offers that open the creator's own branded comparison page (server-side check; no URLs exposed).
  const { offerMode } = await import('@/lib/comparison');
  const { q } = await import('@/lib/db');
  const slugs = [...new Set(rows.map((r: any) => r.offer_slug as string))];
  const offerRows = slugs.length ? await q<{ id: string; slug: string; destination_url: string; destination_mode: string | null }>(
    `select id, slug, destination_url, destination_mode from offers where slug = any($1::text[])`, [slugs]) : [];
  const comparisonSlugs = new Set<string>();
  for (const o of offerRows) if ((await offerMode(o.id, o.destination_url, o.destination_mode, { allowNetwork: false })) === 'comparison') comparisonSlugs.add(o.slug);
  const profileQr = '/app/links/qr?profile=1';
  const maxClicks = Math.max(1, ...rows.map((r) => r.clicks));
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.offer_name, [...(groups.get(r.offer_name) ?? []), r]);

  return (
    <>
      <Header eyebrow="Links" title="One link per place" pop="you post." sub="Each link is tracked on its own, so you can see exactly which post earns. Test any link without counting a click." />

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
        <Panel title="Create a tracked link">
          <LinkBuilder action={addSubLink} offers={cat.filter((o: any) => o.link_ready).map((o: any) => ({ id: o.id, slug: o.slug, name: o.name }))} base={base} partnerSlug={partner.slug} error={sp.error ? ERR[sp.error] ?? 'Something was missing. Try again.' : undefined} />
        </Panel>
        <Panel id="creator-page" title="Your profile page" className="bg-gradient-to-br from-card/70 to-iris/25">
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <SafeImg src={profileQr} alt="QR code for your profile page" width={104} height={104} className="rounded-[14px] border border-line/10 bg-white p-1"
              fallback={<span aria-hidden className="block h-[104px] w-[104px] shrink-0 rounded-[14px] border border-line/10 bg-white" />} />
            <div className="min-w-0">
              <p className="text-sm text-muted">One link for your bio. Your name, your socials and every offer, each tracked.</p>
              <code className="mt-2 block truncate text-[13px] font-medium">{profileUrl.replace(/^https?:\/\//, '')}</code>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={profileUrl} label="Copy profile link" />
            <a className="btn-ghost btn-sm" href={profileQr} download={`${partner.slug}-profile-qr.png`}>QR</a>
            <a className="btn-ghost btn-sm" href={`/c/${partner.slug}`} target="_blank" rel="noopener noreferrer"><IconEye size={15} />Preview</a>
          </div>
          <details className="group mt-5 rounded-[14px] border border-line/10 bg-card/60 p-3">
            <summary className="cursor-pointer list-none text-sm font-medium">Edit socials &amp; photo <span className="text-muted transition group-open:rotate-180">▾</span></summary>
            <form action={saveSocials} className="mt-4 space-y-3">
              <SocialsFields socials={normalizeSocials(me?.socials ?? [])} rows={3} avatarUrl={me?.avatar_url ?? null} />
              <button className="btn-dark btn-sm">Save socials</button>
            </form>
          </details>
        </Panel>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between"><h2 className="label">All links</h2><span className="num text-xs text-muted">{rows.length} links · {rows.reduce((s, r) => s + r.clicks, 0).toLocaleString()} clicks</span></div>
        {!rows.length ? <EmptyState icon={<IconLink size={20} />} title="No links yet" body="Create your first link above, or pick an offer in Offers to get your main link." /> : (
          <div className="space-y-6">
            {[...groups.entries()].map(([offer, list]) => (
              <div key={offer}>
                <h3 className="mb-2 text-[15px] font-semibold tracking-tight">{offer}</h3>
                {comparisonSlugs.has(list[0].offer_slug) && (
                  <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-[14px] border border-uv/20 bg-uv/[0.06] px-3 py-2 text-[13px]">
                    <span className="text-muted">These links open your branded comparison page:</span>
                    <code className="truncate font-medium">{`${appUrl().replace(/^https?:\/\//, '')}/c/${partner.slug}/${list[0].offer_slug}`}</code>
                    <CopyButton text={`${appUrl()}/c/${partner.slug}/${list[0].offer_slug}`} label="Copy page link" />
                  </div>
                )}
                <ul className="grid grid-cols-1 gap-2.5">
                  {list.map((l) => (
                    <li key={l.id} className="flex min-w-0 flex-col gap-4 rounded-[18px] border border-white/70 bg-card/65 p-4 shadow-[0_1px_0_rgba(255,255,255,.7)_inset,0_14px_40px_-26px_rgba(14,11,26,.25)] backdrop-blur-xl sm:flex-row sm:items-center [[data-theme=dark]_&]:border-white/[.07]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <SafeImg src={l.qr} alt={`QR code for ${l.offer_name} ${l.label}`} width={64} height={64} loading="lazy" className="hidden rounded-[10px] border border-line/10 bg-white p-0.5 sm:block"
                        fallback={<span aria-hidden className="hidden h-16 w-16 shrink-0 rounded-[10px] border border-line/10 bg-white sm:block" />} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2"><span className="font-semibold">{l.label}</span>{!l.sub_slug && <span className="chip">Main</span>}</div>
                        <code className="mt-0.5 block truncate text-xs text-muted">{l.full.replace(/^https?:\/\//, '')}</code>
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-line/[.08]" aria-hidden><div className="h-full rounded-full bg-uv" style={{ width: `${(l.clicks / maxClicks) * 100}%` }} /></div>
                          <span className="text-xs text-muted"><b className="num text-fg">{l.clicks.toLocaleString()}</b> clicks · <span className="num">{l.clicks_7d}</span> this week</span>
                        </div>
                      </div>
                      <LinkActions short={l.short} qr={l.qr} fileName={`${l.offer_slug}-${l.sub_slug ?? 'main'}-qr.png`} code={l.code} test={testLink}
                        deletable={l.sub_slug ? <form action={deleteSubLink}><input type="hidden" name="id" value={l.id} /><ConfirmDeleteButton label={l.label} /></form> : undefined} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
