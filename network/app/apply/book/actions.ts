'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { bookCall, cancelCall } from '@/lib/booking/service';
import { rateLimit } from '@/lib/ratelimit';

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? '').trim().slice(0, max);

export async function bookSlot(fd: FormData) {
  const token = str(fd, 't', 100);
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? 'local';
  if (!rateLimit(`book:${ip}`, 20, 10 * 60_000)) redirect(`/apply/book?t=${encodeURIComponent(token)}&error=rate`);
  const r = await bookCall(token, str(fd, 'start', 40), { note: str(fd, 'note', 500), phone: str(fd, 'phone', 40), tz: str(fd, 'tz', 64) });
  if (!r.ok) redirect(r.error === 'not_found' ? '/apply' : `/apply/book?t=${encodeURIComponent(token)}&error=${r.error}`);
  redirect(`/apply/booked?t=${encodeURIComponent(token)}${r.rescheduled ? '&moved=1' : ''}`);
}

export async function cancelBooking(fd: FormData) {
  const token = str(fd, 't', 100);
  await cancelCall(token);
  redirect(`/apply/book?t=${encodeURIComponent(token)}&cancelled=1`);
}
