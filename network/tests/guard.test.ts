import { describe, it, expect } from 'vitest';
import { ownerNameLeak, looksLikePersonalLandingPage } from '../lib/guard';

describe('destination URL leak guard', () => {
  const tokens = ['jane', 'doe'];
  it('flags owner name tokens in AdsByMoney personal landing pages', () => {
    const u = 'https://money.com/lp/savings/lp/best-high-yield-savings-accounts-jane-doe/';
    expect(ownerNameLeak(u, tokens)).toEqual(['jane', 'doe']);
    expect(looksLikePersonalLandingPage(u)).toBe(true);
  });
  it('passes opaque /pr/ links', () => {
    expect(ownerNameLeak('https://secure.example.com/pr/u8a5d7b8', tokens)).toEqual([]);
    expect(looksLikePersonalLandingPage('https://secure.example.com/pr/u8a5d7b8')).toBe(false);
  });
  it('is case-insensitive, decodes, and ignores tiny tokens', () => {
    expect(ownerNameLeak('https://x.com/JANE%20DOE', tokens)).toEqual(['jane', 'doe']);
    expect(ownerNameLeak('https://x.com/ab', ['ab'])).toEqual([]);
  });
});
