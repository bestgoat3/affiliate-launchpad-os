import { DAY_KEYS, normalizeBookingSettings } from '@/lib/booking/slots';
import { getBookingSettings } from '@/lib/booking/service';
import { allSettings, appUrl } from '@/lib/settings';
import { PageHead, Field } from '@/components/ui';
import { saveSettings } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const s = await allSettings();
  const bk = normalizeBookingSettings(s.booking);
  const bkEff = await getBookingSettings();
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
        </section>
        <section className="card space-y-3" aria-label="Booking">
          <div className="label">Booking (on-site, sends calendar invites)</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Timezone"><input name="booking_tz" className="input" defaultValue={bk.timezone} /></Field>
            <Field label="Call length (min)"><input name="booking_slot" type="number" className="input" defaultValue={bk.slot_minutes} /></Field>
            <Field label="Buffer between calls (min)"><input name="booking_buffer" type="number" className="input" defaultValue={bk.buffer_minutes} /></Field>
            <Field label="Minimum notice (hours)"><input name="booking_notice" type="number" className="input" defaultValue={bk.min_notice_hours} /></Field>
            <Field label="Booking window (days)"><input name="booking_window" type="number" className="input" defaultValue={bk.window_days} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {DAY_KEYS.map((d) => <Field key={d} label={d.toUpperCase()}><input name={`booking_day_${d}`} className="input font-mono text-sm" placeholder="closed" defaultValue={(bk.availability[d] ?? []).map((r: any) => `${r.start}-${r.end}`).join(', ')} /></Field>)}
          </div>
          <p className="text-xs text-muted">Hours like 10:00-21:00. Several ranges: 10:00-12:00, 14:00-18:00. Empty = closed.</p>
          <Field label="Meeting link" hint="Your Google Meet / Zoom link. Empty: invites say the link comes before the call."><input name="booking_meeting" className="input" defaultValue={bk.meeting_link} placeholder="https://meet.google.com/..." /></Field>
          <Field label="Your calendar email" hint={bkEff.owner_calendar_email && !bk.owner_calendar_email ? 'Empty here = using the address from server config.' : 'Every booking is sent here as a calendar invite (adds itself to Google Calendar).'}><input name="booking_owner_email" type="email" className="input" defaultValue={bk.owner_calendar_email} /></Field>
          <Field label="Busy calendar (iCal secret address, optional)" hint={'Google Calendar → Settings → your calendar → "Secret address in iCal format". Busy times are hidden from the booking page.' + (bkEff.busy_ics_url && !bk.busy_ics_url ? ' Empty here = using server config.' : '')}><input name="booking_ics" className="input font-mono text-xs" defaultValue={bk.busy_ics_url} /></Field>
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
