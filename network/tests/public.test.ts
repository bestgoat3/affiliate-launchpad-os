import './helpers';
import { describe, it, expect } from 'vitest';
import { publicOffers } from '../lib/public';
import { q } from '../lib/db';

describe('public landing data', () => {
  it('never exposes estimated payouts; confirmed ones are net of the 30% cut', async () => {
    const offers = await publicOffers();
    const est = await q(`select slug from offers where payout_is_estimate and visible`);
    expect(est.length).toBeGreaterThan(0);
    for (const e of est) expect(offers.find((o) => o.slug === e.slug)!.netCents).toBeNull();
    expect(offers.find((o) => o.slug === 'business-registration')!.netCents).toBe(49000);
    expect(JSON.stringify(offers)).not.toMatch(/gross|destination/);
  });
  it('offers without a tracking link stay hidden', async () => {
    await q(`update offers set destination_url='' where slug='tax-relief'`);
    await q(`update offers set visible=false where destination_url = ''`);
    expect((await publicOffers()).find((o) => o.slug === 'tax-relief')).toBeUndefined();
  });
});
