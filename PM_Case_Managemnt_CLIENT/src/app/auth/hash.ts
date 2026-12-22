import { sha256Fallback } from './sha256';

// Must match AuthService.PasswordDigestPrefix on the API.
export const PASSWORD_DIGEST_PREFIX = 'case-tracking|';

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  // Browsers only provide crypto.subtle on HTTPS and localhost.
  const digest = globalThis.crypto?.subtle ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)) : sha256Fallback(bytes);
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

// The plain password never leaves the browser; the API stores a PBKDF2 hash of this digest.
export function hashPassword(password: string): Promise<string> {
  return sha256Hex(PASSWORD_DIGEST_PREFIX + password);
}
