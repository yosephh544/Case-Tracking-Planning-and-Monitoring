// Must match AuthService.PasswordDigestPrefix on the API.
export const PASSWORD_DIGEST_PREFIX = 'case-tracking|';

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// The plain password never leaves the browser; the API stores a PBKDF2 hash of this digest.
// crypto.subtle only exists on HTTPS or localhost, which is also where the app must run.
export function hashPassword(password: string): Promise<string> {
  return sha256Hex(PASSWORD_DIGEST_PREFIX + password);
}
