import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Limits } from './limits';

// The API only ever sees a SHA-256 of the password, so strength rules can only run here.
export const strongPassword: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = (c.value as string) ?? '';
  if (!v) return null;
  const ok = v.length >= Limits.passwordMin && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9]/.test(v);
  return ok ? null : { strongPassword: `Use at least ${Limits.passwordMin} characters with upper and lower case letters, a number and a symbol.` };
};

// Put on the confirm field: matchOther('password') compares with the sibling control of that name.
export function matchOther(sibling: string): ValidatorFn {
  return (c) => (c.value && c.value !== c.parent?.get(sibling)?.value ? { mismatch: 'The passwords do not match.' } : null);
}

// Applicant rules (mirror Helpers/ApplicantRules.cs). Each returns its own message for <app-form-field>.

// Ethiopian mobile: 09XXXXXXXX / 07XXXXXXXX, or +2519…, 2519…, 9… (spaces and dashes allowed).
export function normalizeEthiopianMobile(raw: string): string | null {
  const v = raw.trim();
  if (!v || /[^\d\s()+-]/.test(v)) return null;
  let digits = v.replace(/\D/g, '');
  if (digits.startsWith('251') && digits.length === 12) digits = '0' + digits.slice(3);
  else if (digits.length === 9) digits = '0' + digits;
  return /^0[79]\d{8}$/.test(digits) ? digits : null;
}

export const ethiopianMobile: ValidatorFn = (c) =>
  !c.value || normalizeEthiopianMobile(c.value) ? null : { mobile: 'Enter an Ethiopian mobile number, e.g. 0911000000.' };

// At least a given name and father's name, letters in any script (Amharic included).
export const personName: ValidatorFn = (c) => {
  const v = ((c.value as string) ?? '').trim().replace(/\s+/g, ' ');
  if (!v) return null;
  if (!/^[\p{L}\p{M}][\p{L}\p{M}'.-]*$/u.test(v.replace(/ /g, ''))) return { personName: 'Use letters only.' };
  return v.includes(' ') ? null : { personName: "Enter at least the given name and father's name." };
};

// ID numbers such as Fayda or kebele IDs: letters, digits, "/" and "-".
export const idNumber: ValidatorFn = (c) => {
  const v = ((c.value as string) ?? '').trim();
  if (!v) return null;
  if (v.length < 4 || v.length > Limits.nationalId)
    return { idNumber: `National ID must be 4 to ${Limits.nationalId} characters.` };
  return /^[\p{L}\p{N}][\p{L}\p{N}/-]*$/u.test(v) ? null : { idNumber: 'Use letters, digits, "/" or "-" only.' };
};
