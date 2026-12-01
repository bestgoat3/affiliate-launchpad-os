import { q, one } from './db';
import { brand, getSetting, appUrl } from './settings';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

/** Branded, mobile-first HTML email. Inline styles only (email clients ignore <style> often). */
export function renderEmail(brandName: string, body: string): string {
  const blocks = body.split(/\n{2,}/).map((para) => {
    const btn = para.trim().match(/^\[button:\s*(.+?)\s*\|\s*(\S+)\s*\]$/);
    const lines = para.trim().split('\n');
    if (lines.every((l) => /^\d+\.\s/.test(l))) {
      // Numbered steps: badge + text rows (table layout renders in every mail client).
      return `<tr><td style="padding:0 0 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines.map((l) => {
        const [, n, text] = l.match(/^(\d+)\.\s+(.*)$/) ?? ['', '', l];
        const [head, ...rest] = text.split(': ');
        const body = rest.length ? `<b>${esc(head)}:</b> ${esc(rest.join(': '))}` : esc(text);
        return `<tr><td valign="top" style="width:32px;padding:0 10px 12px 0"><div style="width:26px;height:26px;border-radius:13px;background:#5B2EFF;color:#fff;font-size:13px;font-weight:700;line-height:26px;text-align:center">${esc(n)}</div></td><td style="padding:2px 0 12px;font-size:15px;line-height:1.55;color:#0E0B1A">${body}</td></tr>`;
      }).join('')}</table></td></tr>`;
    }
    if (btn) {
      return `<tr><td style="padding:8px 0 20px"><a href="${esc(btn[2])}" style="display:inline-block;background:#5B2EFF;color:#ffffff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 28px;border-radius:999px">${esc(btn[1])}</a></td></tr>`;
    }
    return `<tr><td style="padding:0 0 16px;font-size:16px;line-height:1.6;color:#0E0B1A">${esc(para).replace(/\n/g, '<br>')}</td></tr>`;
  }).join('');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"></head>
<body style="margin:0;background:#F7F5F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F2"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;border:1px solid #ECE8F5">
<tr><td style="padding:28px 28px 8px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="background:#0E0B1A;color:#F7F5F2;width:36px;height:36px;border-radius:10px;text-align:center;font-weight:700;font-size:18px">${esc(brandName[0] ?? 'M')}</td>
<td style="padding-left:10px;font-weight:600;font-size:17px;color:#0E0B1A">${esc(brandName)}</td></tr></table></td></tr>
<tr><td style="padding:16px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${blocks}<tr><td style="padding:0 0 16px;font-size:16px;line-height:1.6;color:#0E0B1A">— The ${esc(brandName)} team</td></tr></table></td></tr>
<tr><td style="padding:0 28px 28px;font-size:12px;line-height:1.5;color:#6B6680">You are receiving this because you applied to or partner with ${esc(brandName)}. Earnings are never guaranteed.</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * Send a templated email. Uses Resend when RESEND_API_KEY is set; otherwise the email is
 * stored as 'logged' and viewable in Admin -> Emails (so every flow is testable offline).
 */
export interface EmailAttachment { filename: string; content: string; contentType: string }

export async function sendEmail(template: string, to: string, vars: Record<string, string> = {}, relatedId?: string, opts: { attachments?: EmailAttachment[] } = {}): Promise<string> {
  const t = await one<{ subject: string; body: string }>(`select subject, body from email_templates where key=$1`, [template]);
  if (!t) throw new Error(`Unknown email template ${template}`);
  const b = await brand();
  const all = { brand: b.name, app_url: appUrl() + '/app', booking_url: appUrl() + '/apply', ...vars };
  const subject = fill(t.subject, all);
  const html = renderEmail(b.name, fill(t.body, all));
  const attachments = opts.attachments ?? [];
  const row = (await q<{ id: string }>(`insert into emails(to_email, template, subject, html, status, related_id, attachments) values ($1,$2,$3,$4,'queued',$5,$6) returning id`,
    [to, template, subject, html, relatedId ?? null, JSON.stringify(attachments.map((a) => ({ filename: a.filename, content_type: a.contentType, content: a.content })))]))[0];
  if (process.env.RESEND_API_KEY) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM ?? `${b.name} Partnerships <partners@${b.domain}>`, reply_to: process.env.EMAIL_REPLY_TO ?? b.support_email, to, subject, html,
          // Calendar invites: Gmail / Google Calendar read a text/calendar; method=REQUEST attachment and add the event.
          ...(attachments.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, 'utf8').toString('base64'), content_type: a.contentType })) } : {}) }),
      });
      const j: any = await r.json().catch(() => ({}));
      await q(`update emails set status=$2, provider_id=$3, error=$4 where id=$1`, [row.id, r.ok ? 'sent' : 'failed', j.id ?? null, r.ok ? null : JSON.stringify(j).slice(0, 500)]);
    } catch (e: any) {
      await q(`update emails set status='failed', error=$2 where id=$1`, [row.id, String(e?.message ?? e)]);
    }
  } else {
    await q(`update emails set status='logged' where id=$1`, [row.id]);
  }
  return row.id;
}

export async function alertOwner(title: string, message: string): Promise<void> {
  const owners = await q<{ email: string }>(`select email from users where role in ('owner','admin')`);
  for (const o of owners) await sendEmail('owner_alert', o.email, { title, message }).catch(() => undefined);
  const hook = (await getSetting<any>('alerts'))?.slack_webhook_url;
  if (hook) await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `*${title}*\n${message}` }) }).catch(() => undefined);
}
