import { q, one } from './db';
import { checkInvite } from './vetting';
import { fromApplication, missing, STEPS, type CreatorProfile, type StepId } from './creator-profile';

/** Merge: invite answers win over application prefill, but empty values never erase known answers. */
export function mergeProfile(base: CreatorProfile, over: CreatorProfile): CreatorProfile {
  const out: any = { ...base };
  for (const [k, v] of Object.entries(over ?? {})) {
    const empty = v == null || v === '' || (Array.isArray(v) && v.length === 0);
    if (!empty) out[k] = v;
  }
  return out;
}

export async function inviteContext(token: string) {
  const chk = await checkInvite(token);
  if (!chk.ok) return { chk, profile: {} as CreatorProfile, verticals: [] as string[] };
  const inv = chk.invite;
  const app = inv.application_id ? await one(`select name, phone, country, state, answers from applications where id=$1`, [inv.application_id]) : null;
  const profile = mergeProfile(mergeProfile(fromApplication(app), { display_name: inv.name, legal_name: inv.name }), inv.profile ?? {});
  const verticals = (await q<{ vertical: string }>(`select distinct vertical from offers where visible order by vertical`)).map((r) => r.vertical);
  return { chk, profile, verticals };
}

export async function saveInviteProfile(inviteId: string, patch: CreatorProfile, step: StepId | 'account_created', opts: { replace?: boolean } = {}) {
  const idx = STEPS.findIndex((s) => s.id === step);
  const name = idx >= 0 ? STEPS[idx].title : 'Account created';
  await q(`update invites set profile = ${opts.replace ? '$2::jsonb' : 'profile || $2::jsonb'},
      progress = progress || jsonb_build_object('step', $3::text, 'step_name', $4::text, 'step_index', $5::int) || case when progress ? 'opened_at' then '{}'::jsonb else jsonb_build_object('opened_at', now()) end,
      last_activity_at = now() where id=$1`, [inviteId, JSON.stringify(patch), step, name, idx]);
}

/**
 * Gate for creating an account from an invite (password or Google): every guided step must be answered first.
 * Returns where to send the invitee when a step is missing; otherwise saves the merged answers (application prefill
 * included) on the invite so acceptInvite carries them to the partner.
 */
export async function prepareInviteAccount(token: string): Promise<{ ok: true } | { ok: false; redirect: string }> {
  const { chk, profile } = await inviteContext(token);
  if (!chk.ok) return { ok: false, redirect: `/invite/${encodeURIComponent(token)}` };
  const firstGap = STEPS.find((s) => s.id !== 'account' && missing(s.id, profile).length);
  if (firstGap) return { ok: false, redirect: `/invite/${encodeURIComponent(token)}?step=${firstGap.id}&error=${encodeURIComponent('Finish this step first.')}` };
  await saveInviteProfile(chk.invite.id, profile, 'account');
  return { ok: true };
}
