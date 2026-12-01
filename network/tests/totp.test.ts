import { describe, it, expect } from 'vitest';
import { totpCode, verifyTotp, base32Encode, base32Decode, newTotpSecret } from '../lib/totp';

describe('TOTP (admin two-factor)', () => {
  it('matches the RFC 6238 SHA-1 test vector', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    // RFC 6238: T=59s -> 94287082 (8 digits); 6-digit form is the last 6.
    expect(totpCode(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpCode(secret, Math.floor(1111111109 / 30))).toBe('081804');
  });
  it('round-trips base32', () => {
    const b = Buffer.from([0, 1, 2, 250, 255, 9, 77]);
    expect(base32Decode(base32Encode(b)).equals(b)).toBe(true);
  });
  it('accepts current and adjacent codes, rejects others', () => {
    const s = newTotpSecret();
    const now = Date.now();
    const step = Math.floor(now / 30000);
    expect(verifyTotp(s, totpCode(s, step), now)).toBe(true);
    expect(verifyTotp(s, totpCode(s, step - 1), now)).toBe(true);
    expect(verifyTotp(s, totpCode(s, step + 5), now)).toBe(false);
    expect(verifyTotp(s, 'abcdef', now)).toBe(false);
    expect(verifyTotp(s, '12345', now)).toBe(false);
  });
});
