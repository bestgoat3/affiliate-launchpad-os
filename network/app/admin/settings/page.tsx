import { DAY_KEYS, normalizeBookingSettings } from '@/lib/booking/slots';
import { getBookingSettings } from '@/lib/booking/service';
import { cookies } from 'next/headers';
import { allSettings } from '@/lib/settings';
import { creatorExperience } from '@/lib/welcome';
import { centsToDollarsInput } from '@/lib/settings-form';
import { Field } from '@/components/ui';
import { AdminHead, Banner } from '@/components/admin/kit';
import { TiersEditor, ScoringEditor, SaveBar } from '@/components/admin/SettingsControls';
import { saveSettings } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

type SectionId = 'brand' | 'email' | 'cohort' | 'links' | 'revenue' | 'names' | 'tiers' | 'scoring' | 'cx' | 'booking';

/** A collapsible settings group with a one-line plain-English explanation always visible. */
function Section({ id, title, explain, open, children }: { id: SectionId; title: string; explain: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details id={`s-${id}`} open={open} className="card group scroll-mt-24 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-uv">
        <div className="min-w-0">
          <div className="text-[17px] font-semibold">{title}</div>
          <p className="mt-0.5 text-sm text-muted">{explain}</p>
        </div>
        <span aria-hidden className="mt-1 shrink-0 text-muted transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="mt-4 space-y-3 border-t border-line/10 pt-4">{children}</div>
    </details>
  );
}

const ERRORS: Record<string, { text: string; section?: SectionId }> = {
  subid: { text: 'The sub-ID template must include {click_id} (that is how each sale gets matched back to the creator).', section: 'links' },
  tz: { text: 'A timezone was not recognised. Use a name like America/Los_Angeles or America/New_York.', section: 'revenue' },
  tiers: { text: 'Check the tiers.', section: 'tiers' },
  scoring: { text: 'Check the application scoring.', section: 'scoring' },
  json: { text: 'Tiers and scoring could not be read.' },
};

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const s = await allSettings();
  const bk = normalizeBookingSettings(s.booking);
  const bkEff = await getBookingSettings();
  const cx = await creatorExperience();
  const err = sp.error ? ERRORS[sp.error] ?? { text: 'Something was not saved.' } : null;
  // The detailed tiers/scoring message comes from our own httpOnly cookie (set by saveSettings), never from the URL.
  const flash = sp.error === 'tiers' || sp.error === 'scoring' ? (await cookies()).get('settings_err')?.value : undefined;
  const errText = err ? (flash ? flash.slice(0, 200) : err.text) : '';
  const openIf = (id: SectionId) => err?.section === id;
  const tiers: any[] = Array.isArray(s.tiers) ? s.tiers : [];
  const scoring = s.scoring ?? {};

  return (
    <>
      <AdminHead title="Settings" sub="Everything that controls your brand, payouts, tracking and applications. Click a section to open it, then press Save settings at the bottom when you are done." />
      {sp.saved && <Banner tone="good">Saved. Your changes are live.</Banner>}
      {err && <Banner tone="bad">{errText} Nothing was saved. Fix that and press Save settings again.</Banner>}
      <form action={saveSettings} className="space-y-3">
        <Section id="brand" title="Brand" explain="The name and website creators and visitors see on every page, email and legal page." open={!sp.error && !sp.saved}>
          {s.brand.pending_choice && <p className="text-sm text-warn">This is still a placeholder name. Pick your real brand name.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Brand name" hint="Changes the name everywhere: site, emails, legal pages, logo monogram."><input name="brand_name" className="input" defaultValue={s.brand.name} /></Field>
            <Field label="Website domain" hint="Your main site without https://, e.g. yourbrand.com."><input name="brand_domain" className="input" defaultValue={s.brand.domain} /></Field>
            <Field label="Legal entity (company name on legal pages)" hint={`Empty = "${s.brand.name} Partners". Use your LLC name, never a personal name.`}><input name="legal_entity" className="input" defaultValue={s.legal_entity} /></Field>
            <Field label="Legal address (optional)"><input name="legal_address" className="input" defaultValue={s.legal_address} /></Field>
          </div>
        </Section>

        <Section id="email" title="Email and alerts" explain="Where creators can write to you, and where the site pings you when something needs attention.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Support email (public)" hint="Shown to creators and on legal pages. Empty = partners@ your domain."><input name="support_email" className="input" defaultValue={s.brand.support_email} /></Field>
            <Field label="Slack webhook for alerts (optional)" hint="Paste a Slack incoming-webhook link to get alerts in Slack. Leave empty if you do not use Slack."><input name="slack_webhook_url" className="input" defaultValue={s.alerts?.slack_webhook_url ?? ''} /></Field>
          </div>
        </Section>

        <Section id="cohort" title="Cohort and your cut" explain="How many creators you let in at once, and the share of each sale you keep by default.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Your default cut" hint="Your share of each conversion. The creator keeps the rest."><select name="default_cut_bps" className="input" defaultValue={String(s.default_cut_bps)}><option value="3000">30% (creator keeps 70%)</option><option value="2500">25% (creator keeps 75%)</option></select></Field>
            <Field label="Monthly spots shown on the website" hint="Public urgency counter only. Approvals are never blocked or waitlisted."><input name="cohort_cap" type="number" min={0} className="input" defaultValue={s.cohort_cap} /></Field>
          </div>
        </Section>

        <Section id="links" title="Link host and sub-IDs" explain="The web address creators share, and the hidden tags that tell AdsByMoney which creator made each sale." open={openIf('links')}>
          <Field label="Link host" hint="Where creator links live, e.g. go.yourbrand.com (it must point at this app). Empty = go. plus your domain."><input name="link_host" className="input" defaultValue={s.brand.link_host} /></Field>
          <Field label="Sub-ID template" hint="Added to every AdsByMoney link so each sale is matched to the right creator. Leave it as is unless AdsByMoney changes. It must include {click_id}. Other placeholders: {partner_slug} {partner_id} {offer_slug} {sub_slug}."><input name="subid_template" className="input font-mono text-sm" defaultValue={s.subid_template} /></Field>
        </Section>

        <Section id="revenue" title="Revenue posting" explain="When a sale shows up as money on creator dashboards, and whether it starts as pending or approved." open={openIf('revenue')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="When revenue appears" hint="Next day: clicks show right away; money appears the next morning once it matches the AdsByMoney report (most accurate)."><select name="revenue_posting" className="input" defaultValue={s.revenue_posting ?? 'next_day'}><option value="next_day">Next day (matched to the report)</option><option value="instant">Instantly (as each sale comes in)</option></select></Field>
            <Field label="Report timezone" hint="The timezone AdsByMoney uses to decide where one day ends. Usually America/Los_Angeles."><input name="report_timezone" className="input" defaultValue={s.report_timezone ?? 'America/Los_Angeles'} /></Field>
            <Field label="New sales start as" hint="Pending = shown to creators but not paid until approved. Approved = counts toward payouts right away."><select name="postback_default_status" className="input" defaultValue={s.postback_default_status}><option value="pending">Pending (approve when invoiced)</option><option value="approved">Approved</option></select></Field>
          </div>
        </Section>

        <Section id="names" title="Name protection" explain="Words (like your personal name) that must never show up in a link visitors can see.">
          <Field label="Words to block in destination links" hint="Separate with commas. Any offer link containing one of these is flagged so visitors never see it."><input name="owner_name_tokens" className="input" defaultValue={(s.owner_name_tokens ?? []).join(', ')} /></Field>
        </Section>

        <Section id="tiers" title="Tiers" explain="Levels creators unlock as their total earnings grow, and the perk each level gives them." open={openIf('tiers')}>
          <TiersEditor initial={tiers.map((t) => ({ name: String(t?.name ?? ''), perk: String(t?.perk ?? ''), dollars: centsToDollarsInput(Number(t?.min_net_cents) || 0) }))} />
        </Section>

        <Section id="scoring" title="Application scoring" explain="How each new application is scored out of 100, so the best fits rise to the top of your review list." open={openIf('scoring')}>
          <p className="text-sm text-muted">Each number is how many of the 100 points that factor is worth. Together they must add up to exactly 100.</p>
          <ScoringEditor weights={scoring.weights ?? {}} fitNiches={scoring.fit_niches ?? []} bannedNiches={scoring.banned_niches ?? []} bannedCountries={scoring.banned_countries ?? []} />
        </Section>

        <Section id="cx" title="Creator experience" explain="What new creators see in their first week, and whether active creators can book coaching calls with you.">
          <input type="hidden" name="cx_present" value="1" />
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="cx_gate" defaultChecked={cx.onboarding_gate} className="mt-0.5 h-4 w-4 accent-[#5B2EFF]" />Soft-lock new creators' overview until they watch the platform video or take the interactive tour (they can always skip)</label>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="cx_coaching" defaultChecked={cx.coaching_enabled} className="mt-0.5 h-4 w-4 accent-[#5B2EFF]" />Let active creators book 1:1 growth calls (uses your booking availability and calendar email below)</label>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Start-here card (days)" hint="How long the welcome checklist stays on their dashboard."><input name="cx_welcome_days" type="number" min={1} max={60} className="input" defaultValue={cx.welcome_days} /></Field>
            <Field label="Growth call (min)"><input name="cx_coaching_slot" type="number" min={15} max={120} className="input" defaultValue={cx.coaching_slot_minutes} /></Field>
            <Field label="Call notice (hours)" hint="How far ahead a call must be booked."><input name="cx_coaching_notice" type="number" min={1} max={168} className="input" defaultValue={cx.coaching_notice_hours} /></Field>
          </div>
          <p className="text-xs text-muted">Videos: drop <span className="font-mono">rules-30s.mp4</span> and <span className="font-mono">platform-tour.mp4</span> (plus optional .vtt captions and .jpg posters) into <span className="font-mono">public/media/</span>. Until then creators see the captioned storyboard.</p>
        </Section>

        <Section id="booking" title="Booking" explain="When people can book calls with you on this site; every booking emails you a calendar invite." open={sp.error === 'tz'}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Timezone" hint="Your own timezone, e.g. America/New_York."><input name="booking_tz" className="input" defaultValue={bk.timezone} /></Field>
            <Field label="Call length (min)"><input name="booking_slot" type="number" className="input" defaultValue={bk.slot_minutes} /></Field>
            <Field label="Buffer between calls (min)"><input name="booking_buffer" type="number" className="input" defaultValue={bk.buffer_minutes} /></Field>
            <Field label="Minimum notice (hours)"><input name="booking_notice" type="number" className="input" defaultValue={bk.min_notice_hours} /></Field>
            <Field label="Booking window (days)" hint="How far into the future people can book."><input name="booking_window" type="number" className="input" defaultValue={bk.window_days} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {DAY_KEYS.map((d) => <Field key={d} label={d.toUpperCase()}><input name={`booking_day_${d}`} className="input font-mono text-sm" placeholder="closed" defaultValue={(bk.availability[d] ?? []).map((r: any) => `${r.start}-${r.end}`).join(', ')} /></Field>)}
          </div>
          <p className="text-xs text-muted">Hours like 10:00-21:00. Several ranges: 10:00-12:00, 14:00-18:00. Empty = closed.</p>
          <Field label="Meeting link" hint="Your Google Meet / Zoom link. Empty: invites say the link comes before the call."><input name="booking_meeting" className="input" defaultValue={bk.meeting_link} placeholder="https://meet.google.com/..." /></Field>
          <Field label="Your calendar email" hint={bkEff.owner_calendar_email && !bk.owner_calendar_email ? 'Empty here = using the address from server config.' : 'Every booking is sent here as a calendar invite (adds itself to Google Calendar).'}><input name="booking_owner_email" type="email" className="input" defaultValue={bk.owner_calendar_email} /></Field>
          <Field label="Busy calendar (iCal secret address, optional)" hint={'Google Calendar → Settings → your calendar → "Secret address in iCal format". Busy times are hidden from the booking page.' + (bkEff.busy_ics_url && !bk.busy_ics_url ? ' Empty here = using server config.' : '')}><input name="booking_ics" className="input font-mono text-xs" defaultValue={bk.busy_ics_url} /></Field>
        </Section>

        <SaveBar />
      </form>
    </>
  );
}
