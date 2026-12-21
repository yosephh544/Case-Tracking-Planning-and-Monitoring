import { hashPassword, sha256Hex } from './hash';

describe('hash', () => {
  it('computes SHA-256 hex', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashes passwords with the prefix the API expects', async () => {
    // Same value the API seeds for Admin@12345 (AuthService.HashForStorage).
    expect(await hashPassword('Admin@12345')).toBe(await sha256Hex('case-tracking|Admin@12345'));
    expect(await hashPassword('Admin@12345')).toMatch(/^[a-f0-9]{64}$/);
  });
});
