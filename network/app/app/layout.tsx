import { brand } from '@/lib/settings';
import { currentUser } from '@/lib/auth';
import { Shell } from '@/components/Shell';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const b = await brand();
  const u = await currentUser();
  const path = (await headers()).get('x-pathname') ?? '';
  if (!u || path.startsWith('/app/onboarding')) return <>{children}</>;
  return <Shell brandName={b.name} home="/app" user={u.email} nav={[['/app', 'Overview'], ['/app/offers', 'Offers'], ['/app/links', 'Links'], ['/app/stats', 'Stats'], ['/app/payouts', 'Payouts']]}>{children}</Shell>;
}
