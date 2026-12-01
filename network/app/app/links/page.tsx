import QRCode from 'qrcode';
import { requirePartner } from '@/lib/auth';
import { offerCatalog, partnerLinks } from '@/lib/partner-data';
import { linkUrls } from '@/lib/links';
import { PageHead, Field, Empty } from '@/components/ui';
import CopyButton from '@/components/CopyButton';
import { addSubLink, deleteSubLink } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Links' };

export default async function Links({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const [cat, links] = await Promise.all([offerCatalog(partner.id), partnerLinks(partner.id)]);
  const rows = await Promise.all(links.map(async (l: any) => {
    const u = await linkUrls(partner.slug, l.offer_slug, l.sub_slug, l.code);
    const qr = await QRCode.toDataURL(u.short, { margin: 1, width: 240, color: { dark: '#0E0B1A', light: '#FFFFFF' } });
    return { ...l, ...u, qr };
  }));
  return (
    <>
      <PageHead title="Links" sub="One link per place you post. Each is tracked on its own, so you can see what actually works." />
      <form action={addSubLink} className="card mb-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Offer"><select name="offer_id" className="input">{cat.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
        <Field label="Where will you post it?" hint='e.g. "TikTok bio", "IG story", "YouTube description", "Email"'><input name="label" className="input" required maxLength={60} /></Field>
        <button className="btn-primary">Create link</button>
      </form>
      {sp.error && <p role="alert" className="mb-4 text-sm text-bad">Pick an offer and give the link a name.</p>}
      {!rows.length ? <Empty title="No links yet" body="Create your first link above, or pick offers in the Offers tab." /> : (
        <div className="grid gap-3">
          {rows.map((l) => (
            <div key={l.id} className="card flex flex-col gap-4 sm:flex-row sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.qr} alt={`QR code for ${l.offer_name} ${l.label}`} width={84} height={84} className="rounded-lg border border-line/10 bg-white" />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-muted">{l.offer_name}</div>
                <div className="font-semibold">{l.label}</div>
                <code className="mt-1 block truncate text-xs text-muted">{l.full}</code>
                <div className="mt-1 text-xs text-muted"><span className="num">{l.clicks}</span> clicks · <span className="num">{l.clicks_7d}</span> in the last 7 days</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={l.short} label="Copy short link" />
                <a className="btn-ghost btn-sm" href={l.qr} download={`${l.offer_slug}-${l.sub_slug ?? 'main'}-qr.png`}>QR</a>
                {l.sub_slug && <form action={deleteSubLink}><input type="hidden" name="id" value={l.id} /><button className="btn-ghost btn-sm">Delete</button></form>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
