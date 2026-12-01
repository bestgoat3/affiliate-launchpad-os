import { brand } from '@/lib/settings';
import { requireAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  const b = await brand();
  // Offer access requests come from the offers module; count them only if that table exists yet.
  const reqTable = await one<{ t: string | null }>(`select to_regclass('public.offer_access_requests')::text t`).catch(() => null);
  const reqs = reqTable?.t ? await one<{ n: number }>(`select count(*)::int n from offer_access_requests where status='requested'`).catch(() => null) : null;
  const c = await one<{ apps: number; flags: number }>(`select
      (select count(*)::int from applications where stage in ('auto_scored','applied','call_booked','call_done') and not is_demo) apps,
      (select count(*)::int from fraud_flags where status='open') flags`).catch(() => null);
  const groups = [
    { title: 'Command', items: [
      { href: '/admin', label: 'Overview', icon: 'overview' },
      { href: '/admin/applications', label: 'Applications', icon: 'applications', badge: c?.apps ?? 0 },
      { href: '/admin/partners', label: 'Partners', icon: 'partners' },
      { href: '/admin/offers', label: 'Offers', icon: 'offers', badge: reqs?.n ?? 0 },
    ] },
    { title: 'Money', items: [
      { href: '/admin/payouts', label: 'Payouts', icon: 'payouts' },
      { href: '/admin/sync', label: 'Sync health', icon: 'sync', badge: c?.flags ?? 0 },
    ] },
    { title: 'System', items: [
      { href: '/admin/emails', label: 'Emails', icon: 'emails' },
      { href: '/admin/settings', label: 'Settings', icon: 'settings' },
      { href: '/admin/audit', label: 'Audit log', icon: 'audit' },
    ] },
  ];
  return <AdminShell brandName={b.name} user={u.email} groups={groups}>{children}</AdminShell>;
}
