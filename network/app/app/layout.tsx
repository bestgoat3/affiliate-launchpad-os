import { brand } from '@/lib/settings';
import { currentUser } from '@/lib/auth';
import { Shell } from '@/components/Shell';
import { headers } from 'next/headers';
import { one, asPartner } from '@/lib/db';
import { NotificationBell } from '@/components/partner/LiveWidgets';

export const dynamic = 'force-dynamic';

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const b = await brand();
  const u = await currentUser();
  const path = (await headers()).get('x-pathname') ?? '';
  if (!u || path.startsWith('/app/onboarding')) return <>{children}</>;
  const p = u.role === 'partner' ? await one<{ id: string }>(`select id from partners where user_id=$1`, [u.id]) : null;
  const unread = p ? await asPartner(p.id, async (t) => (await t.query(`select count(*)::int n from notifications where read_at is null`))[0].n as number) : 0;
  return (
    <Shell brandName={b.name} home="/app" user={u.email} nav={[['/app', 'Overview'], ['/app/offers', 'Offers'], ['/app/links', 'Links'], ['/app/stats', 'Stats'], ['/app/payouts', 'Payouts']]}>
      {children}
      {p && <NotificationBell initial={unread} />}
    </Shell>
  );
}
