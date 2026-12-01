import { brand } from '@/lib/settings';
import { requireAdmin } from '@/lib/auth';
import { Shell } from '@/components/Shell';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  const b = await brand();
  return (
    <Shell brandName={b.name} home="/admin" user={u.email} nav={[['/admin', 'Overview'], ['/admin/applications', 'Applications'], ['/admin/partners', 'Partners'], ['/admin/offers', 'Offers'], ['/admin/payouts', 'Payouts'], ['/admin/sync', 'Sync health'], ['/admin/emails', 'Emails'], ['/admin/settings', 'Settings'], ['/admin/audit', 'Audit log']]}>
      {children}
    </Shell>
  );
}
