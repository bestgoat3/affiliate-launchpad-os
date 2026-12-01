import { describe, it, expect } from 'vitest';
import { stateCode, fromApplication } from '@/lib/creator-profile';

describe('stateCode', () => {
  it('maps full state names to the right code', () => {
    expect(stateCode('New York')).toBe('NY');
    expect(stateCode('new jersey')).toBe('NJ');
    expect(stateCode('Maryland')).toBe('MD');
    expect(stateCode('Arizona')).toBe('AZ');
    expect(stateCode('  Connecticut ')).toBe('CT');
    expect(stateCode('Washington')).toBe('WA');
    expect(stateCode('Washington, D.C.')).toBe('DC');
  });
  it('accepts two-letter codes in any case and with dots', () => {
    expect(stateCode('ca')).toBe('CA');
    expect(stateCode('N.Y.')).toBe('NY');
  });
  it('returns empty for anything unknown so onboarding asks again', () => {
    expect(stateCode('Ontario')).toBe('');
    expect(stateCode('Nevadaa')).toBe('');
    expect(stateCode('')).toBe('');
    expect(stateCode(undefined)).toBe('');
  });
  it('fromApplication no longer truncates state names', () => {
    expect(fromApplication({ name: 'A', state: 'New York', country: 'US' }).state).toBe('NY');
    expect(fromApplication({ name: 'A', state: 'Minnesota', country: 'US' }).state).toBe('MN');
  });
});
