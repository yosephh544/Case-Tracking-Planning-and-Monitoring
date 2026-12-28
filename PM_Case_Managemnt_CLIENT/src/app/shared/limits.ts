// Mirrors Helpers/FieldLimits.cs and InputPatterns on the API, which has the final say.
export const Limits = {
  username: 100,
  name: 150,
  email: 256,
  roleName: 100,
  description: 300,
  budgetYearName: 50,
  search: 100,
  nationalId: 32,
  phoneNumber: 20,
  // Typed length of an Ethiopian mobile, e.g. "+251 911 000 000"; digits are capped separately.
  mobileInput: 16,
  // Longest common ID: a Fayda FAN has 16 digits; kebele IDs are shorter.
  nationalId: 16,
  caseNumber: 30,
  caseCode: 6,
  smsBody: 480,
  smsSenderId: 11,
  // Upload size per required file, in MB (RequiredFileLimits on the API).
  requiredFileMaxMb: 50,
  requiredFileDefaultMb: 5,
  // Service areas added in one go (ServiceAreaLimits on the API).
  serviceAreaBatch: 200,
  // Client only: the API never sees the plain password.
  passwordMin: 8,
  passwordMax: 128,
} as const;

export const Patterns = {
  username: /^[A-Za-z0-9._@-]+$/,
  caseNumber: /^([A-Za-z]{2,5}-\d{4}-\d{4,8}|[A-Za-z0-9]{1,8}-[A-Za-z0-9]{2,6}-\d{4,8})$/,
  nationalId: /^[A-Za-z0-9-]{4,32}$/,
  caseCode: /^[A-Za-z0-9]{2,6}$/,
  phoneNumber: /^\+?[0-9][0-9 ()-]{5,18}[0-9]$/,
  smsSenderId: /^[A-Za-z0-9 ]{1,11}$/,
} as const;

// Rows per page; the API caps this at PagedRequest.MaxPageSize.
export const PageSizes = { users: 10, cases: 20, auditLog: 25 } as const;

// Example values shown in form placeholders.
export const Examples = {
  username: 'j.doe@agency.gov',
  nationalId: 'ID-10001',
  phoneNumber: '0911000000',
  caseNumber: 'UTL-2026-004821',
} as const;

// GSM-7 SMS: 160 characters alone, 153 per part when split. Any other character (Amharic included)
// switches the whole message to Unicode: 70 alone, 67 per part.
export const SmsSegment = { single: 160, multipart: 153, unicodeSingle: 70, unicodeMultipart: 67 } as const;

const Gsm7 =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const Gsm7Extended = '^{}\\[~]|€';

/** Parts a message is billed as, and whether it needs Unicode. Extended GSM characters count twice. */
export function smsSegments(text: string): { parts: number; unicode: boolean; length: number } {
  let gsmLength = 0;
  for (const ch of text) {
    if (Gsm7.includes(ch)) gsmLength += 1;
    else if (Gsm7Extended.includes(ch)) gsmLength += 2;
    else {
      const length = [...text].length;
      const parts = length <= SmsSegment.unicodeSingle ? 1 : Math.ceil(length / SmsSegment.unicodeMultipart);
      return { parts: length ? parts : 0, unicode: true, length };
    }
  }
  const parts = gsmLength <= SmsSegment.single ? 1 : Math.ceil(gsmLength / SmsSegment.multipart);
  return { parts: gsmLength ? parts : 0, unicode: false, length: gsmLength };
}
