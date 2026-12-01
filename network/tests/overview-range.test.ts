import { describe, it, expect } from 'vitest';
import { rangeFor, realDay } from '../lib/admin-data';

describe('overview rangeFor', () => {
  it('rejects impossible calendar days instead of passing them to SQL', () => {
    expect(realDay('2026-02-31')).toBe(false);
    expect(realDay('2026-02-28')).toBe(true);
    const r = rangeFor('custom', '2026-02-31', '2026-03-05');
    expect(r.key).toBe('month');
    expect(r.label).toBe('month');
  });
  it('swaps a backwards custom range', () => {
    const r = rangeFor('custom', '2026-03-10', '2026-03-01');
    expect(r.key).toBe('custom');
    expect(r.label).toBe('2026-03-01 to 2026-03-10');
    expect(r.fromDay).toBe('2026-03-01');
    expect(r.toDay).toBe('2026-03-10');
  });
  it('labels custom-without-dates as the month data it shows', () => {
    const r = rangeFor('custom');
    expect(r).toMatchObject({ key: 'month', label: 'month' });
  });
});
