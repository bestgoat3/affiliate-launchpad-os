import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { generateSlots, DEFAULT_BOOKING, type BookingSettings } from '../lib/booking/slots';
import { zonedToUtc } from '../lib/booking/tz';
import { busyFromIcs, buildIcs, foldLine, icsEscape } from '../lib/booking/ics';
import { bookCall, cancelCall, setBookingOutcome, clearIcsCache } from '../lib/booking/service';
import { q, one } from '../lib/db';
import { setSetting } from '../lib/settings';

const LA = 'America/Los_Angeles';
const only = (day: keyof BookingSettings['availability'], start: string, end: string): BookingSettings['availability'] =>
  ({ sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], [day]: [{ start, end }] });
const S = (o: Partial<BookingSettings>): BookingSettings => ({ ...DEFAULT_BOOKING, min_notice_hours: 0, buffer_minutes: 0, ...o });
const iso = (d: Date) => d.toISOString();

describe('slot generation', () => {
  // Monday 2027-01-04, 00:00 PST = 08:00Z
  const monday = new Date('2027-01-04T08:00:00Z');

  it('builds 15-minute slots inside availability, in the booking timezone', () => {
    const slots = generateSlots(S({ availability: only('mon', '10:00', '11:00'), window_days: 1 }), monday, []);
    expect(slots.map((x) => iso(x.start))).toEqual(['2027-01-04T18:00:00.000Z', '2027-01-04T18:15:00.000Z', '2027-01-04T18:30:00.000Z', '2027-01-04T18:45:00.000Z']);
    expect(slots.every((x) => x.end.getTime() - x.start.getTime() === 15 * 60_000)).toBe(true);
  });

  it('respects minimum notice', () => {
    const at0430 = new Date('2027-01-04T12:30:00Z'); // 04:30 PST
    const slots = generateSlots(S({ availability: only('mon', '10:00', '11:00'), window_days: 1, min_notice_hours: 6 }), at0430, []);
    expect(slots.map((x) => iso(x.start))).toEqual(['2027-01-04T18:30:00.000Z', '2027-01-04T18:45:00.000Z']);
  });

  it('applies the buffer around busy time and existing bookings', () => {
    const busy = [{ start: new Date('2027-01-04T18:20:00Z'), end: new Date('2027-01-04T18:40:00Z') }]; // 10:20-10:40 PST
    const slots = generateSlots(S({ availability: only('mon', '10:00', '11:00'), window_days: 1, buffer_minutes: 5 }), monday, busy);
    expect(slots.map((x) => iso(x.start))).toEqual(['2027-01-04T18:00:00.000Z', '2027-01-04T18:45:00.000Z']);
  });

  it('handles the spring-forward gap (2:00-3:00 does not exist)', () => {
    const sat = new Date('2027-03-13T08:00:00Z'); // Sat 00:00 PST
    const slots = generateSlots(S({ availability: only('sun', '01:00', '04:00'), window_days: 2 }), sat, []);
    // 01:00 PST (09:00Z) .. 04:00 PDT (11:00Z) = 2 real hours
    expect(slots).toHaveLength(8);
    expect(iso(slots[0].start)).toBe('2027-03-14T09:00:00.000Z');
    expect(iso(slots[7].start)).toBe('2027-03-14T10:45:00.000Z');
  });

  it('resolves fall-back wall times to the first occurrence and keeps daily hours across DST', () => {
    expect(iso(zonedToUtc(2027, 11, 7, 1, 30, LA))).toBe('2027-11-07T08:30:00.000Z'); // 01:30 PDT
    const fri = new Date('2027-11-05T16:00:00Z');
    const slots = generateSlots(S({ availability: { ...only('fri', '10:00', '10:15'), mon: [{ start: '10:00', end: '10:15' }] }, window_days: 4 }), fri, []);
    expect(slots.map((x) => iso(x.start))).toEqual(['2027-11-05T17:00:00.000Z', '2027-11-08T18:00:00.000Z']); // 10:00 PDT, then 10:00 PST
  });

  it('never offers slots beyond the booking window', () => {
    const slots = generateSlots(S({ window_days: 3 }), monday, []);
    expect(slots.every((x) => x.start.getTime() <= monday.getTime() + 3 * 86400_000)).toBe(true);
    expect(slots.length).toBeGreaterThan(0);
  });
});

describe('busy calendar (ICS feed)', () => {
  const feed = [
    'BEGIN:VCALENDAR', 'VERSION:2.0',
    'BEGIN:VEVENT', 'UID:a', 'DTSTART;TZID=America/Los_Angeles:20270104T103000', 'DTEND;TZID=America/Los_Angeles:20270104T110000', 'SUMMARY:Dentist', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b', 'DTSTART;VALUE=DATE:20270105', 'DTEND;VALUE=DATE:20270106', 'SUMMARY:Out all day', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c', 'DTSTART;TZID=America/Los_Angeles:20261228T140000', 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=America/Los_Angeles:20270106T140000', 'SUMMARY:Gym', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:d', 'DTSTART:20270104T200000Z', 'DTEND:20270104T201500Z', 'STATUS:CANCELLED', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:e', 'DTSTART:20270104T210000Z', 'DTEND:20270104T220000Z', 'TRANSP:TRANSPARENT', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:f', 'DTSTART:20270104T230000Z', 'DTEND:20270104T233000Z', 'SUMMARY:Folded line te', ' st', 'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const from = new Date('2027-01-04T08:00:00Z'), to = new Date('2027-01-08T08:00:00Z');

  it('parses TZID, all-day, weekly RRULE with EXDATE, and skips cancelled / free events', () => {
    const b = busyFromIcs(feed, from, to, LA).map((x) => [iso(x.start), iso(x.end)]).sort();
    expect(b).toEqual([
      ['2027-01-04T18:30:00.000Z', '2027-01-04T19:00:00.000Z'], // 10:30-11:00 PST
      ['2027-01-04T22:00:00.000Z', '2027-01-04T23:00:00.000Z'], // Gym Mon 14:00 PST
      ['2027-01-04T23:00:00.000Z', '2027-01-04T23:30:00.000Z'],
      ['2027-01-05T08:00:00.000Z', '2027-01-06T08:00:00.000Z'], // all day Tue in LA
    ]); // Wed gym excluded by EXDATE; cancelled + transparent skipped
  });

  it('keeps recurring wall time across DST', () => {
    const daily = ['BEGIN:VEVENT', 'DTSTART;TZID=America/Los_Angeles:20270312T090000', 'DTEND;TZID=America/Los_Angeles:20270312T093000', 'RRULE:FREQ=DAILY;COUNT=3', 'END:VEVENT'].join('\r\n');
    const b = busyFromIcs(daily, new Date('2027-03-12T00:00:00Z'), new Date('2027-03-16T00:00:00Z'), LA).map((x) => iso(x.start));
    expect(b).toEqual(['2027-03-12T17:00:00.000Z', '2027-03-13T17:00:00.000Z', '2027-03-14T16:00:00.000Z']);
  });

  it('busy events remove slots', () => {
    const slots = generateSlots(S({ availability: only('mon', '10:00', '11:00'), window_days: 1 }), from, busyFromIcs(feed, from, to, LA));
    expect(slots.map((x) => iso(x.start))).toEqual(['2027-01-04T18:00:00.000Z', '2027-01-04T18:15:00.000Z']);
  });
});

describe('ICS invite content', () => {
  const ics = buildIcs({
    uid: 'abc@booking.noblevant.com', sequence: 2, method: 'REQUEST', start: new Date('2027-01-04T18:00:00Z'), end: new Date('2027-01-04T18:15:00Z'),
    summary: 'Noblevant call: Osei, Poku; test', description: 'Line one\nLine two with emoji 💸 and a very long tail that has to be folded because it goes well past the seventy-five octet limit of RFC 5545 — ünïcødé too',
    location: 'https://meet.google.com/abc-defg-hij', url: 'https://meet.google.com/abc-defg-hij', organizer: { name: 'Noblevant Partnerships', email: 'partners@noblevant.com' },
    attendees: [{ name: 'Osei Poku', email: 'osei@example.com' }, { email: 'owner@example.com' }], stamp: new Date('2027-01-01T00:00:00Z'),
  });
  it('uses CRLF line endings and folds every line at 75 octets', () => {
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).toMatch(/\r\n [^\r\n]/); // at least one continuation line
  });
  it('escapes text and carries the invite fields', () => {
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('SUMMARY:Noblevant call: Osei\\, Poku\\; test');
    expect(unfolded).toContain('DESCRIPTION:Line one\\nLine two with emoji 💸');
    for (const s of ['METHOD:REQUEST', 'UID:abc@booking.noblevant.com', 'SEQUENCE:2', 'DTSTART:20270104T180000Z', 'DTEND:20270104T181500Z',
      'ORGANIZER;CN=Noblevant Partnerships:mailto:partners@noblevant.com', 'mailto:osei@example.com', 'mailto:owner@example.com', 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'LOCATION:https://meet.google.com/abc-defg-hij'])
      expect(unfolded).toContain(s);
    expect(icsEscape('a\\b')).toBe('a\\\\b');
  });
  it('never splits a multi-byte character when folding', () => {
    const f = foldLine('DESCRIPTION:' + 'é'.repeat(80));
    expect(() => new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(f))).not.toThrow();
    expect(f.split('\r\n ').join('')).toBe('DESCRIPTION:' + 'é'.repeat(80));
  });
});

describe('booking on site', () => {
  beforeAll(async () => {
    process.env.OWNER_CALENDAR_EMAIL = 'owner-cal@example.com';
    clearIcsCache();
    await setSetting('booking', { ...DEFAULT_BOOKING, availability: { sun: [{ start: '00:00', end: '24:00' }], mon: [{ start: '00:00', end: '24:00' }], tue: [{ start: '00:00', end: '24:00' }], wed: [{ start: '00:00', end: '24:00' }], thu: [{ start: '00:00', end: '24:00' }], fri: [{ start: '00:00', end: '24:00' }], sat: [{ start: '00:00', end: '24:00' }] }, min_notice_hours: 1, meeting_link: 'https://meet.google.com/abc-defg-hij' });
  });
  let n = 0;
  async function app() {
    n++;
    const token = `tok-${n}-${Date.now()}-abcdefghij`;
    return (await q(`insert into applications(resume_token, email, name, stage, score, submitted_at, answers) values ($1,$2,$3,'auto_scored',72,now(),$4) returning *`,
      [token, `applicant${n}-${Date.now()}@example.com`, `Applicant ${n}`, JSON.stringify({ niche: 'personal finance', socials: [{ platform: 'Instagram', handle: '@o.pfinance_', followers: 12000 }] })]))[0];
  }
  const nextSlot = (hours: number) => { const d = new Date(Date.now() + hours * 3600_000); d.setUTCMinutes(0, 0, 0); return d; };

  it('books a slot: stage, call time, applicant + owner calendar invites', async () => {
    const a = await app();
    const start = nextSlot(26);
    const r = await bookCall(a.resume_token, start.toISOString(), { note: 'Excited', tz: 'America/New_York' });
    expect(r.ok).toBe(true);
    const row = (await one(`select stage, call_at from applications where id=$1`, [a.id]))!;
    expect(row.stage).toBe('call_booked');
    expect(new Date(row.call_at).getTime()).toBe(start.getTime());
    const mails = await q(`select to_email, template, subject, attachments from emails where related_id=$1 order by created_at`, [a.id]);
    const mine = mails.find((m) => m.template === 'call_booked')!;
    const owner = mails.find((m) => m.template === 'owner_call_booked')!;
    expect(mine.to_email).toBe(a.email);
    expect(owner.to_email).toBe('owner-cal@example.com');
    expect(mine.subject).toMatch(/E[SD]T/); // shown in the applicant's zone (New York)
    for (const m of [mine, owner]) {
      expect(m.attachments[0].content_type).toBe('text/calendar; charset=utf-8; method=REQUEST');
      expect(m.attachments[0].content).toContain('METHOD:REQUEST');
    }
    const ownerIcs = owner.attachments[0].content.replace(/\r\n /g, '');
    expect(ownerIcs).toContain('Score: 72');
    expect(ownerIcs).toContain('@o.pfinance_');
    expect(mine.attachments[0].content.replace(/\r\n /g, '')).not.toContain('Score:'); // applicant copy has no internal notes
  });

  it('two applicants racing for the same slot: exactly one wins', async () => {
    const [a, b] = [await app(), await app()];
    const start = nextSlot(30).toISOString();
    const res = await Promise.all([bookCall(a.resume_token, start), bookCall(b.resume_token, start)]);
    expect(res.filter((r) => r.ok)).toHaveLength(1);
    expect(res.filter((r) => !r.ok && r.error === 'slot_taken')).toHaveLength(1);
    expect((await one(`select count(*)::int n from bookings where starts_at=$1 and status='booked'`, [start]))!.n).toBe(1);
  });

  it('refuses times that are not offered (notice, unaligned, taken)', async () => {
    const a = await app();
    expect(await bookCall(a.resume_token, new Date(Date.now() + 10 * 60_000).toISOString())).toMatchObject({ ok: false });
    expect(await bookCall(a.resume_token, new Date(nextSlot(40).getTime() + 7 * 60_000).toISOString())).toMatchObject({ ok: false });
    expect(await bookCall('not-a-real-token-xxxxxxxx', nextSlot(40).toISOString())).toEqual({ ok: false, error: 'not_found' });
  });

  it('reschedule bumps SEQUENCE on the same UID; cancel sends METHOD:CANCEL and reopens the slot', async () => {
    const a = await app();
    const s1 = nextSlot(50), s2 = nextSlot(52);
    const r1 = await bookCall(a.resume_token, s1.toISOString());
    const r2 = await bookCall(a.resume_token, s2.toISOString());
    expect(r1.ok && r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;
    expect(r2.rescheduled).toBe(true);
    expect(r2.booking.ics_uid).toBe(r1.booking.ics_uid);
    expect(r2.booking.sequence).toBe(r1.booking.sequence + 1);
    const resched = (await one(`select attachments from emails where related_id=$1 and template='call_rescheduled'`, [a.id]))!;
    expect(resched.attachments[0].content).toContain(`SEQUENCE:${r2.booking.sequence}`);
    expect(await cancelCall(a.resume_token)).toBe(true);
    const cancel = (await one(`select attachments from emails where related_id=$1 and template='call_cancelled'`, [a.id]))!;
    expect(cancel.attachments[0].content).toContain('METHOD:CANCEL');
    expect(cancel.attachments[0].content).toContain(`UID:${r1.booking.ics_uid}`);
    expect((await one(`select stage, call_at from applications where id=$1`, [a.id]))).toMatchObject({ stage: 'auto_scored', call_at: null });
    const b = await app();
    expect((await bookCall(b.resume_token, s2.toISOString())).ok).toBe(true); // slot is free again
  });

  it('admin no-show sends one rebook email; done moves to call_done', async () => {
    const a = await app();
    const r = await bookCall(a.resume_token, nextSlot(60).toISOString());
    if (!r.ok) throw new Error('book failed');
    await setBookingOutcome(r.booking.id, 'no_show', 'test');
    expect((await one(`select stage from applications where id=$1`, [a.id]))!.stage).toBe('auto_scored');
    const rebook = (await one(`select html from emails where related_id=$1 and template='no_show_rebook'`, [a.id]))!;
    expect(rebook.html).toContain(`/apply/book?t=${encodeURIComponent(a.resume_token)}`);
    const b = await app();
    const r2 = await bookCall(b.resume_token, nextSlot(62).toISOString());
    if (!r2.ok) throw new Error('book failed');
    await setBookingOutcome(r2.booking.id, 'done', 'test');
    expect((await one(`select stage from applications where id=$1`, [b.id]))!.stage).toBe('call_done');
  });
});
