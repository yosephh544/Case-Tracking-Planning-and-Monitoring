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
