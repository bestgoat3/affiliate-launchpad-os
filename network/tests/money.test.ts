import { describe, it, expect } from 'vitest';
import { split, netFor, resolveCut, reversalOf, parseDollars, fmt } from '../lib/money';

describe('commission math', () => {
  it('30% cut: $160 offer shows $112 to the partner', () => {
    expect(netFor(16000, 3000)).toBe(11200);
    expect(split(16000, 3000)).toEqual({ gross_cents: 16000, cut_bps: 3000, platform_cents: 4800, net_cents: 11200 });
  });
  it('25% cut', () => {
    expect(split(70000, 2500)).toEqual({ gross_cents: 70000, cut_bps: 2500, platform_cents: 17500, net_cents: 52500 });
  });
  it('$700 at 30% -> $490 net', () => expect(netFor(70000, 3000)).toBe(49000));
  it('rounds the platform amount half-up and never loses a cent', () => {
    for (let g = 0; g < 5000; g += 7) {
      for (const bps of [2500, 3000, 3333]) {
        const s = split(g, bps);
        expect(s.platform_cents + s.net_cents).toBe(g);
        expect(Number.isInteger(s.platform_cents)).toBe(true);
      }
    }
    expect(split(1, 3000).platform_cents).toBe(0);   // 0.3c -> 0
    expect(split(5, 3000).platform_cents).toBe(2);   // 1.5c -> 2 (half up)
    expect(split(333, 2500).platform_cents).toBe(83); // 83.25 -> 83
  });
  it('rejects floats and bad rates', () => {
    expect(() => split(10.5, 3000)).toThrow();
    expect(() => split(100, 10001)).toThrow();
    expect(() => split(100, 25.5)).toThrow();
  });
  it('resolves override > partner > default', () => {
    expect(resolveCut({ offerOverrideBps: 2000, partnerBps: 2500, defaultBps: 3000 })).toBe(2000);
    expect(resolveCut({ offerOverrideBps: null, partnerBps: 2500, defaultBps: 3000 })).toBe(2500);
    expect(resolveCut({ defaultBps: 3000 })).toBe(3000);
    expect(resolveCut({})).toBe(3000);
    expect(resolveCut({ offerOverrideBps: 0, partnerBps: 2500 })).toBe(0);
  });
  it('reversal is the exact negative', () => {
    const s = split(12345, 3000);
    const r = reversalOf(s);
    expect(r.net_cents + s.net_cents).toBe(0);
    expect(r.platform_cents + s.platform_cents).toBe(0);
    expect(r.platform_cents + r.net_cents).toBe(r.gross_cents);
  });
  it('parses and formats dollars without float error', () => {
    expect(parseDollars('$1,234.56')).toBe(123456);
    expect(parseDollars('0.1')).toBe(10);
    expect(parseDollars('700')).toBe(70000);
    expect(parseDollars('-12.05')).toBe(-1205);
    expect(() => parseDollars('1.234')).toThrow();
    expect(fmt(11200)).toBe('$112');
    expect(fmt(11250)).toBe('$112.50');
  });
});
