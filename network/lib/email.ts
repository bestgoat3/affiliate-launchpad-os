import { q, one } from './db';
import { brand, getSetting, appUrl } from './settings';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

// ---------- Branded email ----------
// Table layout + inline styles so it renders the same in Gmail, Apple Mail, Outlook and phones.
// Colors are explicit on every cell (clients that invert colors still get a readable result), and
// Apple Mail / iOS get a real dark palette through the <style> media query.
const C = { ink: '#0E0B1A', body: '#2B2640', muted: '#6B6680', line: '#ECE8F3', bg: '#F4F2EE', card: '#FFFFFF', uv: '#5B2EFF', iris: '#C9B8FF', soft: '#F8F6FF' };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif";

/** Escape, then turn bare https:// links into tappable links (the visible text stays the URL). */
function inline(text: string): string {
  return esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:${C.uv};text-decoration:underline;word-break:break-all">${u}</a>`);
}

function button(label: string, href: string, primary: boolean): string {
  const bg = primary ? C.uv : C.card;
  const fg = primary ? '#FFFFFF' : C.ink;
  const border = primary ? C.uv : '#D9D4E6';
  // Bulletproof button: the padded <a> is the hit area; the cell carries the color for Outlook.
  return `<tr><td style="padding:6px 0 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${bg}" style="border-radius:12px;background:${bg};border:1px solid ${border}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${fg};text-decoration:none;border-radius:12px;letter-spacing:-0.1px">${esc(label)}&nbsp;&rarr;</a>
</td></tr></table></td></tr>`;
}

function steps(lines: string[]): string {
  return `<tr><td style="padding:2px 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:14px;background:${C.soft}">${lines.map((l, i) => {
    const [, n, text] = l.match(/^(\d+)\.\s+(.*)$/) ?? ['', String(i + 1), l];
    const [head, ...rest] = text.split(': ');
    const body = rest.length ? `<b>${esc(head)}:</b> ${inline(rest.join(': '))}` : inline(text);
    const top = i === 0 ? '' : `border-top:1px solid ${C.line};`;
    return `<tr><td valign="top" style="${top}width:28px;padding:14px 0 14px 16px"><div data-step="${esc(n)}" style="width:24px;height:24px;border-radius:8px;background:${C.ink};color:#FFFFFF;font-family:${FONT};font-size:12px;font-weight:700;line-height:24px;text-align:center">${esc(n)}</div></td><td class="em-body" style="${top}padding:15px 16px 14px 12px;font-family:${FONT};font-size:15px;line-height:1.55;color:${C.body}">${body}</td></tr>`;
  }).join('')}</table></td></tr>`;
}

/** A block of "Label: value" lines renders as a clean details card (call time, digest numbers...). */
function details(lines: string[]): string {
  return `<tr><td style="padding:2px 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:14px">${lines.map((l, i) => {
    const k = l.slice(0, l.indexOf(':')); const v = l.slice(l.indexOf(':') + 1).trim();
    const top = i === 0 ? '' : `border-top:1px solid ${C.line};`;
    return `<tr><td class="em-muted" style="${top}padding:12px 16px;width:38%;font-family:${FONT};font-size:13px;color:${C.muted};vertical-align:top">${esc(k)}</td><td class="em-ink" style="${top}padding:12px 16px;font-family:${FONT};font-size:15px;font-weight:600;color:${C.ink}">${inline(v)}</td></tr>`;
  }).join('')}</table></td></tr>`;
}

/**
 * Branded, mobile-first HTML email. Body is plain text: blank-line paragraphs, "[button: Label | url]"
 * (first button primary, later ones secondary), numbered steps, and "Label: value" detail blocks.
 */
export function renderEmail(brandName: string, body: string, opts: { preheader?: string; footerEmail?: string; footerNote?: string; appendix?: string } = {}): string {
  const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  let firstButton = true;
  const blocks = paras.map((para, idx) => {
    const btn = para.match(/^\[button:\s*(.+?)\s*\|\s*(\S+)\s*\]$/);
    if (btn) { const out = button(btn[1], btn[2], firstButton); firstButton = false; return out; }
    const lines = para.split('\n');
    if (lines.every((l) => /^\d+\.\s/.test(l))) return steps(lines);
    if (lines.length >= 2 && lines.every((l) => /^[A-Z][\w ()/'-]{1,28}:\s*\S/.test(l))) return details(lines);
    // A short opening line reads as the headline; everything after is body copy.
    if (idx === 0 && lines.length === 1 && para.length <= 90) {
      return `<tr><td class="em-ink" style="padding:0 0 14px;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.3px;color:${C.ink}">${inline(para)}</td></tr>`;
    }
    return `<tr><td class="em-body" style="padding:0 0 16px;font-family:${FONT};font-size:16px;line-height:1.6;color:${C.body}">${lines.map(inline).join('<br>')}</td></tr>`;
  }).join('');
  const pre = (opts.preheader ?? paras.find((p) => !p.startsWith('[button:')) ?? '').replace(/\s+/g, ' ').slice(0, 110);
  const mono = esc((brandName.trim()[0] ?? 'N').toUpperCase());
  const year = new Date().getFullYear();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(brandName)}</title>
<style>
@media (max-width:600px){ .em-pad{padding-left:22px!important;padding-right:22px!important} .em-outer{padding:16px 10px!important} }
@media (prefers-color-scheme:dark){
  .em-bg{background:#0E0B1A!important} .em-card{background:#1B172C!important;border-color:#2C2640!important}
  .em-ink{color:#F7F5F2!important} .em-body{color:#D9D4E6!important} .em-muted{color:#A9A3BE!important}
}
</style></head>
<body class="em-bg" style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(pre)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="em-bg" style="background:${C.bg}"><tr><td align="center" class="em-outer" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td style="padding:0 6px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="34" height="34" align="center" valign="middle" bgcolor="${C.ink}" style="width:34px;height:34px;border-radius:10px;background:${C.ink};color:#F7F5F2;font-family:${FONT};font-size:17px;font-weight:700;line-height:34px">${mono}</td>
<td class="em-ink" style="padding-left:10px;font-family:${FONT};font-size:17px;font-weight:700;letter-spacing:-0.3px;color:${C.ink}">${esc(brandName)}</td></tr></table></td></tr>
<tr><td class="em-card" style="background:${C.card};border:1px solid ${C.line};border-radius:18px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="height:4px;line-height:4px;font-size:0;background:${C.uv};background-image:linear-gradient(90deg,${C.uv},${C.iris});border-radius:18px 18px 0 0">&nbsp;</td></tr>
<tr><td class="em-pad" style="padding:30px 36px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${blocks}
<tr><td class="em-body" style="padding:4px 0 10px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.body}">The ${esc(brandName)} partnerships team</td></tr>${opts.appendix ? `
<tr><td style="padding:8px 0 10px"><pre style="margin:0;white-space:pre-wrap;word-break:break-all;font-family:Menlo,Consolas,monospace;font-size:10px;line-height:1.4;color:${C.muted}">${esc(opts.appendix)}</pre></td></tr>` : ''}</table></td></tr>
</table></td></tr>
<tr><td class="em-muted" style="padding:20px 10px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted};text-align:center">
${esc(brandName)} &middot; Creator partnerships${opts.footerEmail ? ` &middot; <a href="mailto:${esc(opts.footerEmail)}" style="color:${C.muted};text-decoration:underline">${esc(opts.footerEmail)}</a>` : ''}<br>
${opts.footerNote ? esc(opts.footerNote) : `You&rsquo;re receiving this because you applied to or partner with ${esc(brandName)}.`} Earnings depend on your audience and are never guaranteed.<br>&copy; ${year} ${esc(brandName)}</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * Send a templated email. Uses Resend when RESEND_API_KEY is set; otherwise the email is
 * stored as 'logged' and viewable in Admin -> Emails (so every flow is testable offline).
 */
export interface EmailAttachment { filename: string; content: string; contentType: string }

export interface SendOpts {
  attachments?: EmailAttachment[]; text?: string; footerNote?: string; appendix?: string;
  /**
   * Sensitive payloads (the nightly backup): the full message is sent, but the emails log keeps only the html
   * without the appendix, attachment names without their content, and this text instead of `text`.
   */
  redactStored?: { text?: string };
}

export async function sendEmail(template: string, to: string, vars: Record<string, string> = {}, relatedId?: string, opts: SendOpts = {}): Promise<string> {
  const t = await one<{ subject: string; body: string }>(`select subject, body from email_templates where key=$1`, [template]);
  if (!t) throw new Error(`Unknown email template ${template}`);
  return sendRendered(template, to, t.subject, t.body, vars, relatedId, opts);
}

/** Send an email from a subject + body written in the template syntax (used by templates and broadcasts). */
export async function sendRendered(template: string, to: string, subjectTpl: string, bodyTpl: string, vars: Record<string, string> = {}, relatedId?: string, opts: SendOpts = {}): Promise<string> {
  const b = await brand();
  const all = { brand: b.name, app_url: appUrl() + '/app', booking_url: appUrl() + '/apply', ...vars };
  const subject = fill(subjectTpl, all);
  const html = renderEmail(b.name, fill(bodyTpl, all), { footerEmail: b.support_email, footerNote: opts.footerNote, appendix: opts.appendix });
  const attachments = opts.attachments ?? [];
  const red = opts.redactStored;
  const storedHtml = red ? renderEmail(b.name, fill(bodyTpl, all), { footerEmail: b.support_email, footerNote: opts.footerNote }) : html;
  const storedAtt = attachments.map((a) => ({ filename: a.filename, content_type: a.contentType, ...(red ? { redacted: true } : { content: a.content }) }));
  const row = (await q<{ id: string }>(`insert into emails(to_email, template, subject, html, status, related_id, attachments, text_body) values ($1,$2,$3,$4,'queued',$5,$6,$7) returning id`,
    [to, template, subject, storedHtml, relatedId ?? null, JSON.stringify(storedAtt), (red ? red.text : opts.text) ?? null]))[0];
  if (process.env.RESEND_API_KEY) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.EMAIL_FROM ?? `${b.name} Partnerships <partners@${b.domain}>`, reply_to: process.env.EMAIL_REPLY_TO ?? b.support_email, to, subject, html,
          ...(opts.text ? { text: opts.text } : {}),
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
