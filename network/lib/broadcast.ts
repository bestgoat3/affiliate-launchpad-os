import { z } from 'zod';
import { q, one, tx } from './db';
import { fmt } from './money';
import { brand } from './settings';
import { fill, renderEmail, sendRendered } from './email';
import { normalizePhone, sendSms, smsEnabled, SMS_MAX } from './sms';
import { toCsv, PHONE_SQL } from './backup';

// Partner broadcasts: compose once, preview with merge fields, then a queue drained by the scheduler
// (at most RATE_PER_MIN sends per rolling minute). broadcast_recipients has one row per partner, so
// queueing twice or overlapping workers can never send the same partner the same broadcast twice.

export const RATE_PER_MIN = 50;
const LOCK_KEY = 728312; // advisory lock for claiming queue batches (scheduler uses 728311)

export const SEGMENTS = [
  { id: 'all_active', label: 'All active partners' },
  { id: 'onboarding', label: 'Still onboarding' },
  { id: 'tier', label: 'By tier' },
  { id: 'platform', label: 'By platform' },
  { id: 'inactive_14d', label: 'Inactive 14+ days (no clicks)' },
  { id: 'custom', label: 'Custom pick' },
] as const;

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
export const segmentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('all_active') }),
  z.object({ kind: z.literal('onboarding') }),
  z.object({ kind: z.literal('tier'), tier: z.string().trim().min(1).max(40) }),
  z.object({ kind: z.literal('platform'), platform: z.enum(['instagram', 'tiktok', 'youtube', 'facebook', 'x', 'threads', 'snapchat', 'other']) }),
  z.object({ kind: z.literal('inactive_14d') }),
  z.object({ kind: z.literal('custom'), ids: z.array(uuid).min(1).max(5000) }),
]);
export type Segment = z.infer<typeof segmentSchema>;

export const broadcastSchema = z.object({
  channel: z.enum(['email', 'sms']),
  subject: z.string().trim().max(200),
  body: z.string().trim().min(1).max(10000),
  segment: segmentSchema,
}).superRefine((v, ctx) => {
  if (v.channel === 'email' && !v.subject) ctx.addIssue({ code: 'custom', path: ['subject'], message: 'Add a subject.' });
  if (v.channel === 'sms' && v.body.length > SMS_MAX) ctx.addIssue({ code: 'custom', path: ['body'], message: `SMS is limited to ${SMS_MAX} characters.` });
});
export type BroadcastInput = z.infer<typeof broadcastSchema>;

export interface AudienceRow { id: string; email: string; display_name: string; legal_name: string; phone: string; sms_opt_in: boolean; status: string; tier: string }

/** Partners in a segment. Demo and removed partners are never included; paused partners only by custom pick. */
export async function audience(seg: Segment, channel: 'email' | 'sms' = 'email'): Promise<AudienceRow[]> {
  const where: string[] = ['not p.is_demo', `p.status <> 'removed'`];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('$?', `$${params.length}`)); };
  switch (seg.kind) {
    case 'all_active': where.push(`p.status = 'active'`); break;
    case 'onboarding': where.push(`p.status = 'onboarding'`); break;
    case 'tier': where.push(`p.status in ('active','onboarding')`); add(`lower(p.tier) = lower($?)`, seg.tier); break;
    case 'platform': {
      where.push(`p.status in ('active','onboarding')`);
      params.push(seg.platform);
      const n = `$${params.length}`;
      where.push(`(p.profile->>'primary_platform' = ${n} or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p.socials)='array' then p.socials else '[]'::jsonb end) s where s->>'platform' = ${n}))`);
      break;
    }
    case 'inactive_14d': where.push(`p.status = 'active'`, `coalesce(p.last_click_at, p.created_at) < now() - interval '14 days'`); break;
    case 'custom': add(`p.id = any($?::uuid[])`, seg.ids); break;
  }
  const rows = await q<AudienceRow>(`select p.id, p.email, p.display_name, coalesce(nullif(p.profile->>'legal_name',''), '') legal_name, ${PHONE_SQL} phone, p.sms_opt_in, p.status, p.tier
    from partners p where ${where.join(' and ')} order by p.display_name`, params);
  return channel === 'sms' ? rows.filter((r) => r.sms_opt_in && normalizePhone(r.phone)) : rows;
}

/** Merge fields: {{name}} (first name), {{display_name}}, {{month_net}} (posted net earnings this month, report timezone). */
export async function mergeVars(partnerIds: string[]): Promise<Map<string, Record<string, string>>> {
  if (!partnerIds.length) return new Map();
  const rows = await q(`select p.id, p.display_name, coalesce(nullif(p.profile->>'legal_name',''), p.display_name) legal,
      coalesce((select sum(l.net_cents) from posted_ledger l where l.partner_id=p.id and l.status <> 'reversed'
        and l.occurred_at >= (date_trunc('month', now() at time zone report_tz()) at time zone report_tz())),0)::int month_net
    from partners p where p.id = any($1::uuid[])`, [partnerIds]);
  return new Map(rows.map((r: any) => [r.id, { name: String(r.legal).trim().split(/\s+/)[0] || r.display_name, display_name: r.display_name, month_net: fmt(r.month_net) }]));
}

export const SAMPLE_VARS = { name: 'Jordan', display_name: 'Jordan Creates', month_net: '$1,240.00' };

export async function footerNote(): Promise<string> {
  return `You're receiving this as a ${(await brand()).name} partner.`;
}

/** Rendered preview (HTML for email, text for SMS) with a recipient's merge fields. */
export async function previewBroadcast(b: { channel: string; subject: string; body: string }, vars: Record<string, string>): Promise<{ subject: string; html: string; text: string }> {
  const br = await brand();
  const all = { brand: br.name, ...vars };
  const text = fill(b.body, all);
  return { subject: fill(b.subject, all), text, html: b.channel === 'email' ? renderEmail(br.name, text, { footerEmail: br.support_email, footerNote: await footerNote() }) : '' };
}

export async function saveDraft(input: BroadcastInput, actorId: string | null, id?: string): Promise<string> {
  if (input.channel === 'sms' && !smsEnabled()) throw new Error('SMS is not configured');
  if (id) {
    const r = await q(`update broadcasts set channel=$2, subject=$3, body=$4, segment=$5 where id=$1 and status='draft' returning id`, [id, input.channel, input.subject, input.body, JSON.stringify(input.segment)]);
    if (r.length) return id;
  }
  return (await q<{ id: string }>(`insert into broadcasts(channel, subject, body, segment, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [input.channel, input.subject, input.body, JSON.stringify(input.segment), actorId]))[0].id;
}

/** SMS text for one recipient. Null when merge fields push it past SMS_MAX (it is never silently cut). */
export function smsText(body: string, brandName: string, vars: Record<string, string>): { text: string; ok: boolean } {
  const text = fill(body, { brand: brandName, ...vars });
  return { text, ok: text.length <= SMS_MAX };
}

/** Snapshot the audience into the queue. Safe to call twice: existing recipients are kept as they are. */
export async function queueBroadcast(id: string): Promise<number> {
  const b = await one(`select * from broadcasts where id=$1`, [id]);
  if (!b) throw new Error('Broadcast not found');
  if (b.status !== 'draft' && b.status !== 'queued') return Number(b.total);
  const seg = segmentSchema.parse(b.segment);
  const list = await audience(seg, b.channel);
  if (b.channel === 'sms' && list.length) {
    // The 320-character limit applies to the text each partner receives, after merge fields are filled in.
    const vars = await mergeVars(list.map((r) => r.id));
    const brandName = (await brand()).name;
    const lens = list.map((r) => fill(b.body, { brand: brandName, ...(vars.get(r.id) ?? {}) }).length);
    const over = lens.filter((n) => n > SMS_MAX).length;
    if (over) throw new Error(`${over} recipient${over === 1 ? '' : 's'} would get more than ${SMS_MAX} characters once merge fields are filled in (longest ${Math.max(...lens)}). Shorten the message.`);
  }
  for (const r of list) {
    const to = b.channel === 'sms' ? normalizePhone(r.phone)! : r.email;
    await q(`insert into broadcast_recipients(broadcast_id, partner_id, to_addr) values ($1,$2,$3) on conflict (broadcast_id, partner_id) do nothing`, [id, r.id, to]);
  }
  const n = Number((await one<{ n: number }>(`select count(*)::int n from broadcast_recipients where broadcast_id=$1`, [id]))?.n ?? 0);
  await q(`update broadcasts set status=case when $2 = 0 then 'done' else 'queued' end, total=$2, queued_at=coalesce(queued_at, now()), finished_at=case when $2 = 0 then now() else null end where id=$1`, [id, n]);
  return n;
}

/**
 * Send the next batch. Claiming happens in a short transaction under an advisory lock, so two workers never
 * exceed the rate together; sending happens after commit. A row moves queued -> sending -> sent|failed exactly once.
 */
export async function processBroadcastQueue(): Promise<{ sent: number; failed: number }> {
  // A worker that died mid-send leaves rows in 'sending'. We cannot know whether they went out, so never resend: mark failed.
  await q(`update broadcast_recipients set status='failed', error='interrupted while sending' where status='sending' and claimed_at < now() - interval '15 minutes'`);
  const claimed = await tx(async (t) => {
    const lock = (await t.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock($1) as ok`, [LOCK_KEY]))[0];
    if (!lock?.ok) return [];
    // Eligibility is re-checked at send time: a partner removed, flagged demo or opted out of SMS after the broadcast
    // was queued is skipped, never sent.
    await t.query(`update broadcast_recipients r set status='skipped',
        error = case when p.status='removed' then 'partner removed' when p.is_demo then 'demo partner' else 'not opted in to SMS' end
      from broadcasts b, partners p
      where b.id=r.broadcast_id and p.id=r.partner_id and r.status='queued' and b.status='queued'
        and (p.status='removed' or p.is_demo or (b.channel='sms' and not p.sms_opt_in))`);
    const used = Number((await t.query<{ n: number }>(`select count(*)::int n from broadcast_recipients where status='sending' or sent_at > now() - interval '1 minute'`))[0]?.n ?? 0);
    const allowance = Math.max(0, RATE_PER_MIN - used);
    if (!allowance) return [];
    return t.query<{ id: number; broadcast_id: string; partner_id: string; to_addr: string }>(`update broadcast_recipients r set status='sending', claimed_at=now()
      where r.id in (select x.id from broadcast_recipients x join broadcasts b on b.id=x.broadcast_id where x.status='queued' and b.status='queued' order by x.id limit ${allowance} for update of x skip locked)
      returning r.id, r.broadcast_id, r.partner_id, r.to_addr`);
  });
  let sent = 0, failed = 0;
  if (claimed.length) {
    const bcasts = new Map((await q(`select * from broadcasts where id = any($1::uuid[])`, [[...new Set(claimed.map((c) => c.broadcast_id))]])).map((b: any) => [b.id, b]));
    const vars = await mergeVars([...new Set(claimed.map((c) => c.partner_id))]);
    const note = await footerNote();
    const br = await brand();
    for (const c of claimed) {
      const b = bcasts.get(c.broadcast_id);
      const v = vars.get(c.partner_id) ?? { name: '', display_name: '', month_net: fmt(0) };
      let ok = false, error: string | null = null, emailId: string | null = null;
      try {
        if (b.channel === 'sms') {
          const m = smsText(b.body, br.name, v);
          if (!m.ok) {
            error = `message is ${m.text.length} characters after merge fields (limit ${SMS_MAX}); not sent`;
          } else {
            const r = await sendSms(c.to_addr, m.text);
            ok = r.ok; error = r.error ?? null;
            // The text has gone out (or not) whatever happens to the log row: a failed log insert never turns a sent SMS into 'failed'.
            try {
              emailId = (await q<{ id: string }>(`insert into emails(to_email, template, subject, html, status, provider_id, error, related_id, text_body) values ($1,'broadcast_sms',$2,$3,$4,$5,$6,$7,$8) returning id`,
                [c.to_addr, `SMS: ${m.text.slice(0, 60)}`, `<pre style="white-space:pre-wrap">${m.text.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]!))}</pre>`, r.ok ? 'sent' : 'failed', r.id ?? null, r.error ?? null, b.id, m.text]))[0].id;
            } catch (le: any) {
              const note = `log not saved: ${String(le?.message ?? le)}`.slice(0, 200);
              error = error ? `${error}; ${note}` : note;
            }
          }
        } else {
          emailId = await sendRendered('broadcast', c.to_addr, b.subject, b.body, v, b.id, { footerNote: note });
          const e = await one<{ status: string; error: string | null }>(`select status, error from emails where id=$1`, [emailId]);
          ok = e?.status !== 'failed'; error = e?.error ?? null;
        }
      } catch (e: any) { ok = false; error = String(e?.message ?? e).slice(0, 300); }
      await q(`update broadcast_recipients set status=$2, error=$3, email_id=$4, sent_at=now() where id=$1`, [c.id, ok ? 'sent' : 'failed', error, emailId]);
      if (ok) sent++; else failed++;
    }
  }
  await q(`update broadcasts b set status='done', finished_at=now() where b.status='queued'
    and not exists (select 1 from broadcast_recipients r where r.broadcast_id=b.id and r.status in ('queued','sending'))`);
  return { sent, failed };
}

export async function cancelBroadcast(id: string): Promise<void> {
  await q(`update broadcasts set status='cancelled', finished_at=now() where id=$1 and status in ('draft','queued')`, [id]);
}

export async function broadcastHistory(limit = 30) {
  return q(`select b.id, b.channel, b.subject, b.body, b.segment, b.status, b.total, b.created_at, b.queued_at, b.finished_at,
      count(r.id) filter (where r.status='sent')::int delivered, count(r.id) filter (where r.status='failed')::int failed,
      count(r.id) filter (where r.status in ('queued','sending'))::int waiting, count(r.id) filter (where r.status='skipped')::int skipped
    from broadcasts b left join broadcast_recipients r on r.broadcast_id=b.id group by b.id order by b.created_at desc limit $1`, [limit]);
}

export function segmentLabel(seg: any): string {
  const base = SEGMENTS.find((s) => s.id === seg?.kind)?.label ?? 'Unknown';
  if (seg?.kind === 'tier') return `Tier: ${seg.tier}`;
  if (seg?.kind === 'platform') return `Platform: ${seg.platform}`;
  if (seg?.kind === 'custom') return `Custom pick (${seg.ids?.length ?? 0})`;
  return base;
}

/** Phone list for texting outside the app: only partners who opted in to SMS and have a usable number (same rule as SMS broadcasts). */
export async function phoneListCsv(seg: Segment): Promise<string> {
  const rows = await audience(seg, 'sms');
  return toCsv(['Display name', 'Legal name', 'Phone', 'Phone (E.164)', 'Email', 'SMS opt-in', 'Status', 'Tier'],
    rows.map((r) => [r.display_name, r.legal_name, r.phone, normalizePhone(r.phone) ?? '', r.email, r.sms_opt_in, r.status, r.tier]));
}
