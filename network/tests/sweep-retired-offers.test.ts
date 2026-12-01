import './helpers';
import { describe, it, expect, afterAll } from 'vitest';
import { makePartner, makeClick, offer } from './helpers';
import { q } from '../lib/db';
import { offerPerformance, rangeFor } from '../lib/admin-data';
import { requestOfferAccess } from '../lib/offer-access';

// A day no other test file writes to, so the retired offer has no activity in range.
const D = '2024-02-07';

describe('retired (redirected) offers', () => {
  afterAll(async () => {
    await q(`update offers set redirect_to_offer_id = null where slug='business-registration'`);
  });

  it('drop out of the admin offers table when they have no activity, and cannot be requested', async () => {
    await q(`update offers set redirect_to_offer_id=(select id from offers where slug='zenbusiness') where slug='business-registration'`);
    const retired = await offer('business-registration');
    const rows = await offerPerformance(rangeFor('custom', D, D), false);
    expect(rows.some((r: any) => r.id === retired.id)).toBe(false);
    expect(rows.some((r: any) => r.slug === 'zenbusiness')).toBe(true);

    const p = await makePartner();
    expect(await requestOfferAccess(p.id, retired.id)).toBe('invalid');
  });

  it('still show while they have activity in the range, so totals keep their history', async () => {
    await q(`update offers set redirect_to_offer_id=(select id from offers where slug='zenbusiness') where slug='business-registration'`);
    const retired = await offer('business-registration');
    const p = await makePartner();
    const id = await makeClick(p.id, retired.id);
    await q(`update clicks set ts=$2::timestamptz where id=$1`, [id, `${D}T20:00:00Z`]);
    const rows = await offerPerformance(rangeFor('custom', D, D), false);
    const r = rows.find((x: any) => x.id === retired.id);
    expect(r?.clicks).toBe(1);
  });
});
