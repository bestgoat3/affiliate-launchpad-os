import { describe, it, expect } from 'vitest';
import { HealLadder, HEAL_WINDOW_MS, shouldReloadForStaleDeploy, STALE_RELOAD_KEY, STALE_RELOAD_WINDOW_MS } from '../lib/self-heal';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };

describe('error boundary self-healing ladder', () => {
  it('retry, then refresh, then show the fallback', () => {
    const l = new HealLadder();
    expect(l.next('/app|Error: x', 1000)).toBe('retry');
    expect(l.next('/app|Error: x', 1100)).toBe('refresh');
    expect(l.next('/app|Error: x', 1200)).toBe('show');
    expect(l.next('/app|Error: x', 1300)).toBe('show');
  });

  it('counts each error separately and starts over after the window', () => {
    const l = new HealLadder();
    expect(l.next('a', 0)).toBe('retry');
    expect(l.next('b', 10)).toBe('retry');
    expect(l.next('a', 20)).toBe('refresh');
    expect(l.next('a', 20 + HEAL_WINDOW_MS)).toBe('retry');
  });

  it('count tells whether a retry stuck (healed) and clear resets', () => {
    const l = new HealLadder();
    l.next('k', 0);
    expect(l.count('k', 1)).toBe(1);
    expect(l.count('k', HEAL_WINDOW_MS + 1)).toBe(0);
    l.clear('k');
    expect(l.count('k', 1)).toBe(0);
    expect(l.next('k', 2)).toBe('retry');
  });
});

describe('stale-deploy reload guard', () => {
  it('reloads once for chunk / server-action skew errors, never for other errors', () => {
    for (const msg of ['ChunkLoadError: Loading chunk 4219 failed.', 'Failed to fetch dynamically imported module: /x.js', 'Error: Failed to find Server Action "abc"', 'Loading CSS chunk 12 failed']) {
      expect(shouldReloadForStaleDeploy(msg, mem(), 1_000_000)).toBe(true);
    }
    expect(shouldReloadForStaleDeploy('TypeError: x is undefined', mem(), 1_000_000)).toBe(false);
  });

  it('does not loop: a second reload within 30 s is refused, allowed again after', () => {
    const s = mem();
    expect(shouldReloadForStaleDeploy('ChunkLoadError', s, 1_000_000)).toBe(true);
    expect(s.m.get(STALE_RELOAD_KEY)).toBe('1000000');
    expect(shouldReloadForStaleDeploy('ChunkLoadError', s, 1_000_000 + 5_000)).toBe(false);
    expect(shouldReloadForStaleDeploy('ChunkLoadError', s, 1_000_000 + STALE_RELOAD_WINDOW_MS + 1)).toBe(true);
  });

  it('still reloads when storage is blocked', () => {
    const blocked = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); } };
    expect(shouldReloadForStaleDeploy('ChunkLoadError', blocked, 1_000_000)).toBe(true);
    expect(shouldReloadForStaleDeploy('ChunkLoadError', null, 1_000_000)).toBe(true);
  });
});
