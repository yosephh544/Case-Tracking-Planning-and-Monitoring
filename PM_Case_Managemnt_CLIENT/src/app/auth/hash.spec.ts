import { hashPassword, sha256Hex } from './hash';

describe('hash', () => {
  it('computes SHA-256 hex', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashes passwords with the prefix the API expects', async () => {
    // Same digest the API stores for this password (AuthService.HashForStorage).
    expect(await hashPassword('Sample@1234')).toBe(await sha256Hex('case-tracking|Sample@1234'));
    expect(await hashPassword('Sample@1234')).toMatch(/^[a-f0-9]{64}$/);
  });
});
