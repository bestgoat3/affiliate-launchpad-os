import { redirect } from 'next/navigation';
import { requireAdmin, audit } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { AdminHead } from '@/components/admin/kit';
import { Field } from '@/components/ui';
import SocialsFields from '@/components/SocialsFields';
import { socialsFromForm } from '@/lib/socials';
import { fallbackAvatar } from '@/lib/creator-profile';
import { slugify } from '@/lib/tracking';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My creator portal' };

async function createMyPortal(fd: FormData) {
  'use server';
  const admin = await requireAdmin();
  const existing = await one(`select id from partners where user_id=$1`, [admin.id]);
  if (existing) redirect('/app');
  const name = String(fd.get('display_name') ?? '').trim().slice(0, 80) || admin.name || 'Owner';
  const socials = socialsFromForm(fd);
  const base = slugify(String(fd.get('slug') ?? '').trim() || name) || 'owner';
  let slug = base;
  for (let i = 2; await one(`select 1 from partners where slug=$1`, [slug]); i++) slug = `${base}${i}`;
  // The owner's own creator account: same portal and links as every creator, 0% house cut (keeps 100%),
  // excluded from the public spots counter. It goes through the same post-signup onboarding as a creator.
  const p = await one<{ id: string }>(`insert into partners(user_id, slug, display_name, email, status, cut_bps, tier, socials, is_owner, onboarding)
    values ($1,$2,$3,lower($4),'onboarding',0,'Associate',$5,true,$6) returning id`,
    [admin.id, slug, name, admin.email, JSON.stringify(socials), JSON.stringify({ step: 'agreement', last_activity_at: new Date().toISOString() })]);
  const av = fallbackAvatar(socials as any);
  if (p && av) await q(`update partners set avatar_url=$2 where id=$1`, [p.id, av]);
  await audit(admin, 'owner_portal.create', slug);
  redirect('/app/onboarding');
}

export default async function MyPortal() {
  const admin = await requireAdmin();
  const p = await one(`select id from partners where user_id=$1`, [admin.id]);
  if (p) redirect('/app');
  return (
    <div className="max-w-2xl">
      <AdminHead title="My creator portal" sub="Your own creator account inside Noblevant: the exact dashboard, offers, tracked links and payouts your creators see. Your cut is 0%, so you keep 100% of what your links earn." />
      <form action={createMyPortal} className="card space-y-4">
        <Field label="Name on your creator page"><input name="display_name" className="input" defaultValue={admin.name ?? ''} required /></Field>
        <Field label="Link name" hint="Your links look like noblevant.com/c/this-name. Letters, numbers and dashes."><input name="slug" className="input" placeholder="e.g. karl" /></Field>
        <SocialsFields socials={[]} rows={6} />
        <p className="text-xs text-muted">Add every platform you post on (Instagram, TikTok, YouTube, X, Facebook, Threads). They show on your creator page and are used the same way as a creator&apos;s for vetting and offer matching. You can edit them later under Links.</p>
        <button className="btn-primary">Create my creator portal</button>
      </form>
    </div>
  );
}
