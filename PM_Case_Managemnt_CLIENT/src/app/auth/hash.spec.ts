import { hashPassword, sha256Hex } from './hash';
import { sha256Fallback } from './sha256';

describe('hash', () => {
  it('computes SHA-256 hex', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('gives the same digest without crypto.subtle, at every padding length', async () => {
    for (let n = 0; n <= 200; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) & 255);
      const native = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      expect(Array.from(sha256Fallback(bytes))).toEqual(Array.from(native));
    }
  });

  it('hashes passwords with the prefix the API expects', async () => {
    // Same digest the API stores for this password (AuthService.HashForStorage).
    expect(await hashPassword('Sample@1234')).toBe(await sha256Hex('case-tracking|Sample@1234'));
    expect(await hashPassword('Sample@1234')).toMatch(/^[a-f0-9]{64}$/);
  });
});
