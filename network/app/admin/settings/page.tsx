import { allSettings, appUrl } from '@/lib/settings';
import { PageHead, Field } from '@/components/ui';
import { saveSettings } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const s = await allSettings();
  return (
    <>
      <PageHead title="Settings" sub="One place for the brand, rates, cohort and tracking." />
      {sp.saved && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Saved.</p>}
      {sp.error && <p className="mb-4 rounded-xl bg-[#fde2df] px-4 py-2 text-sm text-bad">{sp.error === 'subid' ? 'The sub-ID template must include {click_id}.' : 'Tiers and scoring must be valid JSON.'}</p>}
      <form action={saveSettings} className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3">
          <div className="label">Brand {s.brand.pending_choice && '(placeholder: pick a name from research/naming.md)'}</div>
          <Field label="Brand name" hint="Changes the name everywhere: site, emails, legal pages, logo monogram."><input name="brand_name" className="input" defaultValue={s.brand.name} /></Field>
          <Field label="Domain"><input name="brand_domain" className="input" defaultValue={s.brand.domain} /></Field>
          <Field label="Link host" hint="Where partner links live, e.g. go.yourbrand.com (point it at this app)."><input name="link_host" className="input" defaultValue={s.brand.link_host} /></Field>
          <Field label="Support email (public)"><input name="support_email" className="input" defaultValue={s.brand.support_email} /></Field>
          <Field label="Legal entity (shown as operator on legal pages)" hint={`Empty = "${s.brand.name} Partners". Use your LLC name, never a personal name.`}><input name="legal_entity" className="input" defaultValue={s.legal_entity} /></Field>
          <Field label="Legal address (optional)"><input name="legal_address" className="input" defaultValue={s.legal_address} /></Field>
        </section>
        <section className="card space-y-3">
          <div className="label">Partners</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Default cut"><select name="default_cut_bps" className="input" defaultValue={String(s.default_cut_bps)}><option value="3000">30%</option><option value="2500">25%</option></select></Field>
            <Field label="Cohort cap"><input name="cohort_cap" type="number" className="input" defaultValue={s.cohort_cap} /></Field>
            <Field label="Revenue posting" hint="Next day: clicks are live, revenue appears the next morning matched to the AdsByMoney report."><select name="revenue_posting" className="input" defaultValue={s.revenue_posting ?? 'next_day'}><option value="next_day">Next day (matched to report)</option><option value="instant">Instant (as postbacks arrive)</option></select></Field>
            <Field label="Report timezone" hint="The day boundary AdsByMoney reports use."><input name="report_timezone" className="input" defaultValue={s.report_timezone ?? 'America/Los_Angeles'} /></Field>
          </div>
          <Field label="Booking URL" hint="Google Calendar appointment schedule link (calendar.app.google/...) or a Calendly link. Calendly bookings are detected automatically; with Google Calendar the applicant confirms the time they picked."><input name="booking_url" className="input" defaultValue={s.booking_url} /></Field>
          <Field label="Calendly webhook" hint="Create a webhook subscription for invitee.created, invitee.canceled and invitee_no_show.created pointing here, and set CALENDLY_WEBHOOK_SIGNING_KEY."><input readOnly className="input font-mono text-xs" value={`${appUrl()}/api/webhooks/calendly`} /></Field>
          <Field label="Slack webhook for alerts (optional)"><input name="slack_webhook_url" className="input" defaultValue={s.alerts?.slack_webhook_url ?? ''} /></Field>
        </section>
        <section className="card space-y-3">
          <div className="label">Tracking</div>
          <Field label="Sub-ID template" hint="Appended to every AdsByMoney link. Confirmed: s1/s2/s3. Placeholders: {click_id} {partner_slug} {partner_id} {offer_slug} {sub_slug}"><input name="subid_template" className="input font-mono text-sm" defaultValue={s.subid_template} /></Field>
          <Field label="New postback conversions start as"><select name="postback_default_status" className="input" defaultValue={s.postback_default_status}><option value="pending">Pending (approve when invoiced)</option><option value="approved">Approved</option></select></Field>
          <Field label="Name words to block in destination links" hint="Comma separated. Offer links containing these are flagged so visitors never see them."><input name="owner_name_tokens" className="input" defaultValue={(s.owner_name_tokens ?? []).join(', ')} /></Field>
        </section>
        <section className="card space-y-3">
          <div className="label">Tiers and scoring (JSON)</div>
          <Field label="Tiers" hint="min_net_cents = lifetime net needed."><textarea name="tiers" className="input min-h-[160px] py-2 font-mono text-xs" defaultValue={JSON.stringify(s.tiers, null, 2)} /></Field>
          <Field label="Application scoring"><textarea name="scoring" className="input min-h-[160px] py-2 font-mono text-xs" defaultValue={JSON.stringify(s.scoring, null, 2)} /></Field>
        </section>
        <div className="lg:col-span-2"><button className="btn-primary">Save settings</button></div>
      </form>
    </>
  );
}
