import './helpers';
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { one, q } from '../lib/db';
import { newApplication, submitApplication } from '../lib/vetting';
import { POST } from '../app/api/applications/[id]/booked/route';

describe('booking without Calendly webhooks (embed postMessage)', () => {
  it('moves the stage to call_booked only with the right resume token', async () => {
    const a = await newApplication(`book${Date.now()}@example.com`);
    await q(`update applications set name='B', answers='{"socials":[{"platform":"TikTok","handle":"@b","followers":1000}]}' where id=$1`, [a.id]);
    await submitApplication(a.id);
    const call = (token: string) => POST(new NextRequest(`http://x/api/applications/${a.id}/booked`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, event_uri: 'https://api.calendly.com/scheduled_events/ABC-123', invitee_uri: 'https://api.calendly.com/scheduled_events/ABC-123/invitees/XYZ' }) }), { params: Promise.resolve({ id: a.id }) });
    expect((await call('wrong-token')).status).toBe(404);
    expect((await one(`select stage from applications where id=$1`, [a.id]))!.stage).toBe('auto_scored');
    expect((await call(a.resume_token)).status).toBe(200);
    const row = (await one(`select stage, call_event_uri from applications where id=$1`, [a.id]))!;
    expect(row).toMatchObject({ stage: 'call_booked', call_event_uri: 'https://api.calendly.com/scheduled_events/ABC-123' });
  });
});
