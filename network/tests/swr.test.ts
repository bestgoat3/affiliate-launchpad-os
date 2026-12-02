import { describe, it, expect, vi } from 'vitest';
import { swr, swrInvalidate } from '../lib/swr';

describe('public-page data cache (stale-while-revalidate + timeout)', () => {
  it('serves fresh values from memory, then stale while one refresh runs', async () => {
    let n = 0;
    const load = vi.fn(async () => ++n);
    expect(await swr('t1', load, { ttlMs: 50 })).toBe(1);
    expect(await swr('t1', load, { ttlMs: 50 })).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 60));
    expect(await swr('t1', load, { ttlMs: 50 })).toBe(1); // stale, instantly
    expect(await swr('t1', load, { ttlMs: 50 })).toBe(1); // still one refresh in flight
    await new Promise((r) => setTimeout(r, 5));
    expect(load).toHaveBeenCalledTimes(2);
    expect(await swr('t1', load, { ttlMs: 50 })).toBe(2);
  });

  it('a failing or slow database keeps the last good value', async () => {
    await swr('t2', async () => 'good', { ttlMs: 1 });
    await new Promise((r) => setTimeout(r, 5));
    expect(await swr('t2', async () => { throw new Error('db down'); }, { ttlMs: 1 })).toBe('good');
    await new Promise((r) => setTimeout(r, 5));
    expect(await swr('t2', () => new Promise<string>(() => {}), { ttlMs: 1, timeoutMs: 20 })).toBe('good');
  });

  it('first load: times out to the fallback, or throws without one', async () => {
    expect(await swr('t3', () => new Promise<string>(() => {}), { ttlMs: 1000, timeoutMs: 20, fallback: () => 'fallback' })).toBe('fallback');
    await expect(swr('t4', () => new Promise<string>(() => {}), { ttlMs: 1000, timeoutMs: 20 })).rejects.toThrow(/no answer/);
  });

  it('invalidate drops cached values', async () => {
    await swr('t5', async () => 'old', { ttlMs: 60_000 });
    swrInvalidate('t5');
    expect(await swr('t5', async () => 'new', { ttlMs: 60_000 })).toBe('new');
  });
});
