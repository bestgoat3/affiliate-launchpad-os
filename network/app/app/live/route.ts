import { NextResponse, type NextRequest } from 'next/server';
import crypto from 'node:crypto';
import { currentUser } from '@/lib/auth';
import { one, asPartner } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Lightweight live feed for the partner dashboard: today's clicks, recent clicks and unread notifications.
 * Every query runs as app_partner (RLS) so a partner only ever sees their own rows. Supports If-None-Match.
 */
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || u.role !== 'partner') return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const p = await one<{ id: string; status: string }>(`select id, status from partners where user_id=$1`, [u.id]);
  if (!p || p.status === 'removed') return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const data = await asPartner(p.id, async (t) => {
    const today = (await t.query(`select count(*)::int clicks, count(*) filter (where is_unique)::int uniques
      from clicks where not is_bot and ts >= (date_trunc('day', now() at time zone report_tz()) at time zone report_tz())`))[0];
    const month = (await t.query(`select count(*)::int clicks from clicks where not is_bot
      and ts >= (date_trunc('month', now() at time zone report_tz()) at time zone report_tz())`))[0];
    const recent = await t.query(`select c.id, c.ts, coalesce(c.source, c.utm->>'source', 'direct') source, c.device, c.country,
        o.name offer, coalesce(lk.label, 'Main link') link
      from clicks c left join links lk on lk.id = c.link_id left join partner_offer_catalog() o on o.id = c.offer_id
      where not c.is_bot order by c.ts desc limit 8`);
    const unread = (await t.query(`select count(*)::int n from notifications where read_at is null`))[0].n;
    return { today, month, recent, unread };
  });

  const etag = `"${crypto.createHash('sha1').update(JSON.stringify([data.today, data.month, data.recent[0]?.id ?? '', data.unread])).digest('base64url').slice(0, 20)}"`;
  const headers = { ETag: etag, 'Cache-Control': 'private, no-cache' };
  if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json({ ...data, at: new Date().toISOString() }, { headers });
}
