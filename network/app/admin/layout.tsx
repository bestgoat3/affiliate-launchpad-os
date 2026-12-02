import { brand } from '@/lib/settings';
import { requireAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { openRequestCount } from '@/lib/offer-access';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  const [b, reqs, c] = await Promise.all([
    brand(),
    openRequestCount().catch(() => 0),
    one<{ apps: number; flags: number }>(`select
      (select count(*)::int from applications where stage in ('auto_scored','applied','call_booked','call_done') and not is_demo) apps,
      (select count(*)::int from fraud_flags where status='open') flags`).catch(() => null),
  ]);
  const groups = [
    { title: 'Command', items: [
      { href: '/admin', label: 'Overview', icon: 'overview' },
      { href: '/admin/my-portal', label: 'My creator portal', icon: 'partners' },
      { href: '/admin/applications', label: 'Applications', icon: 'applications', badge: c?.apps ?? 0 },
      { href: '/admin/partners', label: 'Partners', icon: 'partners' },
      { href: '/admin/insights', label: 'Insights', icon: 'chart' },
      { href: '/admin/offers', label: 'Offers', icon: 'offers' },
      { href: '/admin/requests', label: 'Offer requests', icon: 'bolt', badge: reqs ?? 0 },
      { href: '/admin/comparison', label: 'Comparison pages', icon: 'offers' },
      { href: '/admin/broadcast', label: 'Broadcast', icon: 'broadcast' },
    ] },
    { title: 'Money', items: [
      { href: '/admin/payouts', label: 'Payouts', icon: 'payouts' },
      { href: '/admin/sync', label: 'Sync health', icon: 'sync', badge: c?.flags ?? 0 },
      { href: '/admin/backup', label: 'Backup', icon: 'backup' },
    ] },
    { title: 'System', items: [
      { href: '/admin/emails', label: 'Emails', icon: 'emails' },
      { href: '/admin/settings', label: 'Settings', icon: 'settings' },
      { href: '/admin/audit', label: 'Audit log', icon: 'audit' },
    ] },
  ];
  return <AdminShell brandName={b.name} user={u.email} groups={groups}>{children}</AdminShell>;
}
