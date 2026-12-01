import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick } from './helpers';
import { asPartner } from '../lib/db';
import { ingestConversion } from '../lib/ledger';
import { partnerOverview, breakdown, offerCatalog, partnerLinks, insights } from '../lib/partner-data';
import { createLink } from '../lib/links';

// Every query the partner app runs must work under RLS (no "permission denied").
describe('partner app queries run under RLS', () => {
  it('overview, stats, offers, links, insights, payouts', async () => {
    const p = await makePartner();
    const o = await offer();
    await createLink(p.id, o.id, null);
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'pp-1', status: 'approved' });
    const ov = await partnerOverview(p.id);
    expect(ov.earn.approved).toBe(49000);
    for (const d of ['offer', 'link', 'source', 'device', 'country', 'hour', 'os'] as const) await breakdown(p.id, d);
    expect((await offerCatalog(p.id)).length).toBeGreaterThan(0);
    expect((await partnerLinks(p.id)).length).toBe(1);
    expect((await insights(p.id)).length).toBeGreaterThan(0);
    const pay = await asPartner(p.id, (t) => t.query(`select coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed from ledger`));
    expect(pay[0].owed).toBe(49000);
    await asPartner(p.id, (t) => t.query(`select l.id, o.name from ledger l left join partner_offer_catalog() o on o.id=l.offer_id`));
    await asPartner(p.id, (t) => t.query(`select id, amount_cents from payouts`));
  });
});
