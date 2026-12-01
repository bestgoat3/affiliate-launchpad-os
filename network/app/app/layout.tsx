import { brand } from '@/lib/settings';
import { requirePartner } from '@/lib/auth';
import { Shell } from '@/components/Shell';
import { headers } from 'next/headers';
import { asPartner } from '@/lib/db';
import { NotificationBell } from '@/components/partner/LiveWidgets';
import ProductTour from '@/components/onboarding/ProductTour';
import HelpMenu from '@/components/onboarding/HelpMenu';
import { creatorExperience } from '@/lib/welcome';
import { completeTour } from './xp-actions';

export const dynamic = 'force-dynamic';

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const b = await brand();
  const path = (await headers()).get('x-pathname') ?? '';
  if (path.startsWith('/app/onboarding')) return <>{children}</>;
  // Gate every partner page here, before any loading.tsx boundary starts streaming, so logged-out
  // visitors, admins and creators who haven't finished onboarding get a real HTTP redirect.
  // (/app/live is a route handler and does its own check.)
  const { user, partner } = await requirePartner();
  const p = { id: partner.id };
  const cx = await creatorExperience();
  const unread = p ? await asPartner(p.id, async (t) => (await t.query(`select count(*)::int n from notifications where read_at is null`))[0].n as number) : 0;
  return (
    <Shell brandName={b.name} home="/app" user={user.email} nav={[['/app', 'Overview'], ['/app/offers', 'Offers'], ['/app/links', 'Links'], ['/app/stats', 'Stats'], ['/app/payouts', 'Payouts'], ...(cx.coaching_enabled ? [['/app/coaching', 'Coaching'] as [string, string]] : [])]}>
      {children}
      {p && <NotificationBell initial={unread} />}
      <HelpMenu coaching={cx.coaching_enabled} />
      <ProductTour onComplete={completeTour} />
    </Shell>
  );
}
