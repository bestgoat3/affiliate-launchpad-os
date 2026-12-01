'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { z } from 'zod';
import { q, one } from '@/lib/db';
import { newApplication, submitApplication } from '@/lib/vetting';
import { rateLimit } from '@/lib/ratelimit';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/settings';
import { randomToken, sha256 } from '@/lib/auth';

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? '').trim().slice(0, max);

async function load(token: string) {
  const a = await one(`select * from applications where resume_token=$1`, [token]);
  if (!a) redirect('/apply?error=expired');
  return a;
}

export async function startApplication(fd: FormData) {
  if (str(fd, 'website')) redirect('/apply/booked'); // honeypot: bots fill hidden fields
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? 'local';
  if (!rateLimit(`apply:${ip}`, 8, 3600_000)) redirect('/apply?error=rate');
  const parsed = z.object({
    name: z.string().min(2).max(120), email: z.string().email().max(200),
    phone: z.string().min(7).max(40), country: z.string().min(2).max(60), state: z.string().max(60),
  }).safeParse({ name: str(fd, 'name'), email: str(fd, 'email').toLowerCase(), phone: str(fd, 'phone'), country: str(fd, 'country'), state: str(fd, 'state') });
  if (!parsed.success) redirect('/apply?error=fields');
  const d = parsed.data;
  // Resume an unfinished application for the same email instead of creating duplicates.
  const open = await one(`select resume_token from applications where lower(email)=$1 and stage='started' order by created_at desc limit 1`, [d.email]);
  const token = open?.resume_token ?? (await newApplication(d.email, str(fd, 'code') || null)).resume_token;
  const verify = randomToken(16);
  await q(`update applications set name=$2, phone=$3, country=$4, state=$5, answers = answers || jsonb_build_object('verify_hash', $6::text), updated_at=now() where resume_token=$1`,
    [token, d.name, d.phone, d.country, d.state, sha256(verify)]);
  await sendEmail('verify_email', d.email, { name: d.name, url: `${appUrl()}/apply/verify?t=${token}&v=${verify}` }).catch(() => undefined);
  redirect(`/apply?t=${token}&step=2`);
}

export async function saveStep(fd: FormData) {
  const token = str(fd, 't', 60);
  const step = Number(fd.get('step'));
  const a = await load(token);
  const patch: Record<string, unknown> = {};
  if (step === 2) {
    const socials = [];
    for (let i = 0; i < 5; i++) {
      const handle = str(fd, `handle_${i}`, 80);
      if (!handle) continue;
      socials.push({ platform: str(fd, `platform_${i}`, 30), handle, url: str(fd, `url_${i}`, 300), followers: Math.max(0, Math.min(1e9, Number(str(fd, `followers_${i}`).replace(/[^\d]/g, '')) || 0)), avg_views: Math.max(0, Math.min(1e9, Number(str(fd, `views_${i}`).replace(/[^\d]/g, '')) || 0)) });
    }
    if (!socials.length) redirect(`/apply?t=${token}&step=2&error=socials`);
    patch.socials = socials;
  } else if (step === 3) {
    Object.assign(patch, { niche: str(fd, 'niche'), audience_age: str(fd, 'audience_age'), audience_location: str(fd, 'audience_location'), interests: str(fd, 'interests'), content_styles: fd.getAll('content_styles').map(String).slice(0, 10) });
  } else if (step === 4) {
    Object.assign(patch, { experience: str(fd, 'experience'), networks_used: str(fd, 'networks_used'), offer_types: fd.getAll('offer_types').map(String).slice(0, 10), hours_per_week: Math.min(80, Number(fd.get('hours_per_week')) || 0), goal_90d: str(fd, 'goal_90d') });
  } else if (step === 5) {
    const agreements = { ftc: fd.get('ftc') === 'on', no_fake_traffic: fd.get('no_fake_traffic') === 'on', no_misleading: fd.get('no_misleading') === 'on', terms: fd.get('terms') === 'on' };
    if (!Object.values(agreements).every(Boolean)) redirect(`/apply?t=${token}&step=5&error=agree`);
    Object.assign(patch, { why: str(fd, 'why', 1500), agreements, agreed_at: new Date().toISOString() });
  }
  await q(`update applications set answers = answers || $2::jsonb, updated_at=now() where id=$1`, [a.id, JSON.stringify(patch)]);
  if (step === 5) {
    await submitApplication(a.id);
    redirect(`/apply/book?t=${token}`);
  }
  redirect(`/apply?t=${token}&step=${step + 1}`);
}
