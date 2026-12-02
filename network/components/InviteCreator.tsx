import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { Field, Pill } from '@/components/ui';
import CopyButton from '@/components/CopyButton';
import { addCreator, resendInvite, revokeInvite } from '@/app/admin/actions';
import { appUrl, getSetting } from '@/lib/settings';

const ONBOARD_STEPS: [string, string][] = [['agreement', 'Agreement'], ['payout', 'Payout'], ['tax', 'Tax'], ['quiz', 'Compliance check'], ['first_links', 'First links']];

/** Where a partner is in the in-app onboarding (after account creation). */
export function partnerOnboardingStep(status: string, ob: any): { label: string; done: number; total: number } {
  if (status === 'active' || ob?.completed_at) return { label: 'Onboarding complete', done: 5, total: 5 };
  const done = ONBOARD_STEPS.filter(([k]) => k !== 'first_links' && ob?.[k]).length;
  const next = ONBOARD_STEPS.find(([k]) => k === 'first_links' || !ob?.[k]);
  return { label: `In app: ${next?.[1] ?? 'First links'}`, done, total: 5 };
}

export function InviteCreatorForm({ back = '/admin/applications?tab=invites', link, invited }: { back?: string; link?: string; invited?: string }) {
  return (
    <InviteFormInner back={back} link={link} invited={invited} />
  );
}

async function InviteFormInner({ back, link, invited }: { back: string; link?: string; invited?: string }) {
  const offers = await q<{ id: string; name: string; vertical: string }>(`select id, name, vertical from offers where visible order by sort, name`);
  // Same tier list as the decision form and the partner page (editable in Settings).
  const tierSetting = await getSetting<{ name: string }[]>('tiers');
  const tiers = (Array.isArray(tierSetting) ? tierSetting.map((t) => t?.name).filter(Boolean) : []) as string[];
  const tierNames = tiers.length ? tiers : ['Associate'];
  return (
    <form action={addCreator} className="card space-y-3">
      <input type="hidden" name="back" value={back} />
      <div className="label">Invite creator</div>
      <p className="text-sm text-muted">One click sends a branded invite from the partnerships team with a &quot;Start your onboarding&quot; button and the full step-by-step. Replies go to the partnerships inbox.</p>
      {link && link.startsWith(`${appUrl()}/invite/`) && (
        <div className="rounded-xl border border-uv/30 bg-iris/15 p-3 text-sm">
          <div className="font-medium">Invite sent{invited ? ` to ${invited}` : ''}. Link for DMs (shown once):</div>
          <div className="mt-2 flex items-start gap-2"><code className="min-w-0 flex-1 break-all text-xs">{link}</code><CopyButton text={link} /></div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input name="name" className="input" required autoComplete="off" /></Field>
        <Field label="Email"><input name="email" type="email" className="input" required autoComplete="off" /></Field>
        <Field label="Cut"><select name="cut_bps" className="input"><option value="3000">30% (creator keeps 70%)</option><option value="2500">25% (creator keeps 75%)</option><option value="1000">10% (creator keeps 90%)</option></select></Field>
        <Field label="Starting tier"><select name="tier" className="input">{tierNames.map((t) => <option key={t}>{t}</option>)}</select></Field>
      </div>
      <details className="text-sm"><summary className="cursor-pointer text-muted">Limit which offers they see (default: all)</summary>
        <div className="mt-2 flex flex-wrap gap-2">{offers.map((o) => <label key={o.id} className="chip cursor-pointer py-1.5 text-xs"><input type="checkbox" name="offers" value={o.id} className="accent-[#5B2EFF]" />{o.name}</label>)}</div>
      </details>
      <button className="btn-primary">Send invite</button>
    </form>
  );
}

/** Every invite with live onboarding progress (profile steps before the account, app steps after). */
export async function InviteProgressTable({ back = '/admin/applications?tab=invites' }: { back?: string }) {
  const rows = await q(`select i.id, i.email, i.name, i.kind, i.created_at, i.expires_at, i.used_at, i.revoked_at, i.progress, i.last_activity_at,
      p.id partner_id, p.display_name, p.status pstatus, p.onboarding, p.avatar_url
    from invites i left join partners p on lower(p.email) = lower(i.email)
    order by coalesce(i.last_activity_at, i.created_at) desc limit 150`);
  return (
    <div className="card overflow-x-auto">
      <div className="label mb-2">Invited creators · onboarding progress</div>
      <table className="table">
        <thead><tr><th>Creator</th><th>Sent</th><th>Progress</th><th>Last activity</th><th></th></tr></thead>
        <tbody>{rows.map((i: any) => {
          const st = i.used_at ? 'used' : i.revoked_at ? 'revoked' : new Date(i.expires_at) < new Date() ? 'expired' : 'open';
          const pr = i.progress ?? {};
          let progress: React.ReactNode;
          if (i.partner_id) {
            const o = partnerOnboardingStep(i.pstatus, i.onboarding);
            progress = <span className="flex items-center gap-2"><Pill tone={o.done === o.total ? 'good' : 'uv'}>{o.label}</Pill><span className="num text-xs text-muted">{o.done}/{o.total}</span></span>;
          } else if (st !== 'open') progress = <Pill tone="bad">{st}</Pill>;
          else if (!pr.opened_at) progress = <Pill>Not opened yet</Pill>;
          else progress = <span className="flex items-center gap-2"><Pill tone="warn">Profile: {pr.step_name ?? 'started'}</Pill><span className="num text-xs text-muted">{Math.max(0, Number(pr.step_index ?? 0)) + 1}/6</span></span>;
          const last = i.partner_id ? (i.onboarding?.last_activity_at ?? i.last_activity_at) : i.last_activity_at;
          return (
            <tr key={i.id}>
              <td><div className="font-medium">{i.partner_id ? <Link className="text-uv underline" href={`/admin/partners/${i.partner_id}`}>{i.display_name}</Link> : (i.name || '—')}</div><div className="text-xs text-muted">{i.email}{i.kind === 'admin' ? ' · direct invite' : ' · approved application'}</div></td>
              <td className="text-xs">{new Date(i.created_at).toLocaleDateString('en-US')}</td>
              <td>{progress}</td>
              <td className="text-xs">{last ? new Date(last).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td>
              <td><div className="flex justify-end gap-2">
                {!i.used_at && !i.partner_id && <form action={resendInvite}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value={back} /><button className="btn-ghost btn-sm">Resend</button></form>}
                {st === 'open' && <form action={revokeInvite}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value={back} /><button className="btn-ghost btn-sm">Revoke</button></form>}
              </div></td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
