import fs from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { getAvatar } from './avatars';
import { q } from './db';

// Brand: pearl, ink, ultraviolet. Fonts are bundled (public/fonts, SIL OFL) so rendering never needs the network.
const PEARL = '#F7F5F2';
const INK = '#0E0B1A';
const UV = '#5B2EFF';
const MUTED = '#5b5670';
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_HEADERS = { 'cache-control': 'public, max-age=3600, s-maxage=86400' };

let assets: Promise<{ regular: Buffer; bold: Buffer; icon: string }> | null = null;
function loadAssets() {
  assets ??= (async () => {
    const pub = path.join(process.cwd(), 'public');
    const [regular, bold, icon] = await Promise.all([
      fs.readFile(path.join(pub, 'fonts', 'InstrumentSans-Regular.ttf')),
      fs.readFile(path.join(pub, 'fonts', 'InstrumentSans-Bold.ttf')),
      fs.readFile(path.join(pub, 'icon-512.png')),
    ]);
    return { regular, bold, icon: `data:image/png;base64,${icon.toString('base64')}` };
  })().catch((e) => { assets = null; throw e; });
  return assets;
}

/** Satori renders PNG, JPEG, GIF and SVG; anything else (WebP, ICO) falls back to a monogram. */
function dataUri(mime: string | null | undefined, data: Uint8Array | Buffer | null | undefined): string | null {
  if (!data || !data.length || !mime || !/^image\/(png|jpeg|gif|svg\+xml)$/.test(mime)) return null;
  return `data:${mime};base64,${Buffer.from(data).toString('base64')}`;
}

export async function avatarDataUri(partnerId: string): Promise<string | null> {
  const img = await getAvatar(`partner:${partnerId}`).catch(() => null);
  return img ? dataUri(img.mime, img.data) : null;
}

/** Up to 4 provider logos for an offer, read from the logo cache (bytes in the DB; never fetched here). */
export async function offerLogos(offerId: string): Promise<{ company: string; src: string | null }[]> {
  try {
    const rows = await q<{ company: string; content: Buffer | null; content_type: string | null }>(
      `select x.company, l.content, l.content_type from (
         select distinct on (company) company, domain, featured, sort from offer_companies where visible and offer_id=$1
         order by company, featured desc, sort) x
       left join company_logos l on l.domain = regexp_replace(lower(x.domain), '^www\\.', '') and l.status = 'ok'
       order by x.featured desc, (l.content is not null) desc, x.sort, x.company limit 4`, [offerId]);
    return rows.map((r) => ({ company: r.company, src: dataUri(r.content_type, r.content) }));
  } catch { return []; }
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const initials = (s: string) => s.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase() || 'N';

function Brand({ icon }: { icon: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={icon} width={64} height={64} style={{ borderRadius: 18 }} alt="" />
      <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, color: INK, letterSpacing: -0.5 }}>Noblevant</div>
    </div>
  );
}

function Frame({ icon, children, footer }: { icon: string; children: React.ReactNode; footer: string }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: PEARL, padding: '56px 72px', fontFamily: 'Instrument Sans', position: 'relative' }}>
      <div style={{ position: 'absolute', top: -220, right: -180, width: 620, height: 620, borderRadius: 620, background: 'radial-gradient(circle, rgba(91,46,255,0.20), rgba(91,46,255,0) 70%)', display: 'flex' }} />
      <Brand icon={icon} />
      <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>{children}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 24, color: MUTED }}>
        <div style={{ display: 'flex' }}>{footer}</div>
        <div style={{ display: 'flex', width: 120, height: 8, borderRadius: 8, background: UV }} />
      </div>
    </div>
  );
}

function Monogram({ text, size, radius, bg = INK, fg = '#C9B8FF' }: { text: string; size: number; radius: number; bg?: string; fg?: string }) {
  return (
    <div style={{ width: size, height: size, borderRadius: radius, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.38), fontWeight: 700 }}>{text}</div>
  );
}

async function render(node: React.ReactElement): Promise<ImageResponse> {
  const a = await loadAssets();
  return new ImageResponse(node, {
    ...OG_SIZE,
    headers: OG_HEADERS,
    fonts: [
      { name: 'Instrument Sans', data: a.regular, weight: 400, style: 'normal' },
      { name: 'Instrument Sans', data: a.bold, weight: 700, style: 'normal' },
    ],
  });
}

export async function creatorImage(c: { name: string; handles: string[]; avatar: string | null }): Promise<ImageResponse> {
  const { icon } = await loadAssets();
  const name = clip(c.name, 28);
  return render(
    <Frame icon={icon} footer="noblevant.com">
      <div style={{ display: 'flex', alignItems: 'center', gap: 56 }}>
        {c.avatar
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={c.avatar} width={240} height={240} style={{ borderRadius: 240, objectFit: 'cover', border: `6px solid ${UV}` }} alt="" />
          : <Monogram text={initials(c.name)} size={240} radius={240} />}
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 720 }}>
          <div style={{ display: 'flex', fontSize: name.length > 18 ? 64 : 80, fontWeight: 700, color: INK, letterSpacing: -2, lineHeight: 1.05 }}>{`${name}'s picks`}</div>
          {c.handles.length > 0 && <div style={{ display: 'flex', fontSize: 30, color: MUTED, marginTop: 18 }}>{clip(c.handles.slice(0, 3).map((h) => `@${h}`).join('  ·  '), 60)}</div>}
          <div style={{ display: 'flex', fontSize: 34, color: UV, fontWeight: 700, marginTop: 26 }}>Curated finance offers on Noblevant</div>
        </div>
      </div>
    </Frame>,
  );
}

export async function linkImage(l: { offer: string; creator: string; logos: { company: string; src: string | null }[]; avatar: string | null }): Promise<ImageResponse> {
  const { icon } = await loadAssets();
  const offer = clip(l.offer, 36);
  const logos = l.logos.filter((x) => x.src).length ? l.logos.filter((x) => x.src) : l.logos;
  return render(
    <Frame icon={icon} footer="Compare options on noblevant.com">
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        {logos.length > 0 && (
          <div style={{ display: 'flex', gap: 22, marginBottom: 34 }}>
            {logos.slice(0, 4).map((x, i) => (
              <div key={i} style={{ display: 'flex', width: 112, height: 112, borderRadius: 28, background: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 24px rgba(14,11,26,0.10)' }}>
                {x.src
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={x.src} width={76} height={76} style={{ objectFit: 'contain', borderRadius: 12 }} alt="" />
                  : <Monogram text={initials(x.company).slice(0, 1)} size={76} radius={18} />}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', fontSize: offer.length > 22 ? 68 : 84, fontWeight: 700, color: INK, letterSpacing: -2, lineHeight: 1.05 }}>{offer}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 26 }}>
          {l.avatar
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={l.avatar} width={56} height={56} style={{ borderRadius: 56, objectFit: 'cover' }} alt="" />
            : <Monogram text={initials(l.creator)} size={56} radius={56} />}
          <div style={{ display: 'flex', fontSize: 36, color: UV, fontWeight: 700 }}>{`Recommended by ${clip(l.creator, 32)}`}</div>
        </div>
      </div>
    </Frame>,
  );
}

/** Brand-only card for unknown or inactive creators/links: a preview is never blank. */
export async function fallbackImage(): Promise<ImageResponse> {
  const { icon } = await loadAssets();
  return render(
    <Frame icon={icon} footer="noblevant.com">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 80, fontWeight: 700, color: INK, letterSpacing: -2 }}>Creator picks, vetted.</div>
        <div style={{ display: 'flex', fontSize: 36, color: UV, fontWeight: 700, marginTop: 22 }}>Curated finance offers on Noblevant</div>
      </div>
    </Frame>,
  );
}
