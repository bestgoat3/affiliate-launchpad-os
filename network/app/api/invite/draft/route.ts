import { NextResponse, type NextRequest } from 'next/server';
import { checkInvite } from '@/lib/vetting';
import { readStep, STEPS, type StepId } from '@/lib/creator-profile';
import { inviteContext, saveInviteProfile } from '@/lib/invite-onboarding';
import { rateLimit } from '@/lib/ratelimit';

/** Autosave of the invite onboarding form (no validation; the step's Continue button validates). */
export async function POST(req: NextRequest) {
  const fd = await req.formData().catch(() => null);
  if (!fd) return NextResponse.json({ ok: false }, { status: 400 });
  const token = String(fd.get('token') ?? '');
  const step = String(fd.get('step') ?? '') as StepId;
  if (!token || token.length > 100 || !STEPS.some((s) => s.id === step) || !rateLimit(`draft:${token}`, 120, 3600_000)) return NextResponse.json({ ok: false }, { status: 400 });
  const chk = await checkInvite(token);
  if (!chk.ok) return NextResponse.json({ ok: false }, { status: 404 });
  const { verticals } = await inviteContext(token);
  await saveInviteProfile(chk.invite.id, readStep(step, fd, verticals), step);
  return NextResponse.json({ ok: true });
}
