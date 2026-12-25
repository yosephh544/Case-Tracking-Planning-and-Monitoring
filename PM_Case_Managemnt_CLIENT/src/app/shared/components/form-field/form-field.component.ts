import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NgControl, Validators } from '@angular/forms';
import { IconName } from '../icon/icon.component';

let nextId = 0;

// Ethiopian mobiles: 10 digits from 0 (0911…), 12 from 251 (+251911…), 9 when the 0 is left out (911…).
// Separators do not count; digits past the limit are dropped.
function capMobileDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  const max = digits.startsWith('251') ? 12 : digits.startsWith('0') ? 10 : 9;
  if (digits.length <= max) return value;
  let seen = 0;
  let end = 0;
  while (end < value.length && seen < max) if (/\d/.test(value[end++])) seen++;
  return value.slice(0, end);
}

// Characters each `allow` mode lets through while typing or pasting; anything else is dropped.
export type AllowedChars = 'any' | 'name' | 'phone' | 'id' | 'digits';
const Disallowed: Record<Exclude<AllowedChars, 'any'>, { pattern: RegExp; note: string }> = {
  name: { pattern: /[^\p{L}\p{M}\s'.-]/gu, note: 'Only letters, spaces and \' . - are allowed.' },
  phone: { pattern: /[^\d\s+()-]/g, note: 'Only digits, spaces and + ( ) - are allowed.' },
  id: { pattern: /[^\p{L}\p{N}/-]/gu, note: 'Only letters, digits, / and - are allowed.' },
  digits: { pattern: /\D/g, note: 'Only digits are allowed.' },
};

// Labelled input for reactive forms: <app-form-field label="Username" formControlName="username" />
// Shows the control's first error once it has been touched. Values are never rendered as HTML.
@Component({
  selector: 'app-form-field',
  standalone: false,
  templateUrl: './form-field.component.html',
  styleUrl: './form-field.component.css',
})
export class FormFieldComponent implements ControlValueAccessor, OnInit {
  readonly label = input.required<string>();
  readonly type = input<'text' | 'password' | 'email' | 'tel' | 'number' | 'search'>('text');
  readonly placeholder = input('');
  readonly autocomplete = input('off');
  readonly maxlength = input<number | null>(null);
  readonly minlength = input<number | null>(null);
  readonly hint = input('');
  // Message for a `pattern` error, e.g. "Use the format UTL-2026-004821".
  readonly patternMessage = input('');
  readonly icon = input<IconName | ''>('');
  readonly readonly = input(false);
  // Blocks characters outside this set as they are typed or pasted, e.g. allow="phone".
  readonly allow = input<AllowedChars>('any');
  readonly inputMode = computed(() => (this.allow() === 'phone' || this.allow() === 'digits' ? 'tel' : null));
  // Short note shown after a character was refused.
  readonly blockedNote = signal<string | null>(null);
  private blockedTimer: ReturnType<typeof setTimeout> | undefined;

  readonly id = `ff-${++nextId}`;
  readonly iconName = computed<IconName>(() => this.icon() || 'info');
  readonly value = signal('');
  readonly disabled = signal(false);
  readonly revealed = signal(false);
  readonly error = signal<string | null>(null);

  private readonly ngControl = inject(NgControl, { self: true, optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    if (this.ngControl) this.ngControl.valueAccessor = this;
  }

  // Re-evaluated on every control event (value, status, touched), e.g. markAllAsTouched() on submit.
  ngOnInit(): void {
    const sub = this.ngControl?.control?.events.subscribe(() => this.error.set(this.currentError()));
    this.destroyRef.onDestroy(() => sub?.unsubscribe());
  }

  private currentError(): string | null {
    const c = this.ngControl?.control;
    if (!c || !c.errors || !(c.touched || c.dirty)) return null;
    const e = c.errors;
    if (e['required']) return `${this.label()} is required.`;
    if (e['pattern']) return this.patternMessage() || `${this.label()} is not in the right format.`;
    if (e['maxlength']) return `${this.label()} must be at most ${e['maxlength'].requiredLength} characters.`;
    if (e['minlength']) return `${this.label()} must be at least ${e['minlength'].requiredLength} characters.`;
    if (e['email']) return 'Enter a valid email address.';
    if (e['server']) return e['server'] as string;
    // Custom validators can return their own message, e.g. { mismatch: 'The passwords do not match.' }.
    const custom = Object.values(e).find((v) => typeof v === 'string');
    if (custom) return custom as string;
    return `${this.label()} is invalid.`;
  }

  // Drives aria-required on the input, which the global styles turn into the label's red *.
  required(): boolean {
    return !!this.ngControl?.control?.hasValidator(Validators.required);
  }

  get inputType(): string {
    return this.type() === 'password' && this.revealed() ? 'text' : this.type();
  }

  onInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    let v = el.value;
    const rule = this.allow() === 'any' ? null : Disallowed[this.allow() as Exclude<AllowedChars, 'any'>];
    if (rule) {
      let clean = v.replace(rule.pattern, '');
      let note = rule.note;
      if (this.allow() === 'phone') {
        const capped = capMobileDigits(clean);
        if (capped !== clean) {
          clean = capped;
          note = 'Ethiopian mobile numbers have 10 digits (12 with 251).';
        }
      }
      if (clean !== v) {
        // Keep the caret where the user was typing, minus the characters removed before it.
        const caret = el.selectionStart ?? clean.length;
        const removedBefore = v.slice(0, caret).length - v.slice(0, caret).replace(rule.pattern, '').length;
        el.value = clean;
        el.setSelectionRange(caret - removedBefore, caret - removedBefore);
        v = clean;
        this.showBlocked(note);
      }
    }
    this.value.set(v);
    this.onChange(v);
  }

  private showBlocked(note: string): void {
    this.blockedNote.set(note);
    clearTimeout(this.blockedTimer);
    this.blockedTimer = setTimeout(() => this.blockedNote.set(null), 2500);
  }

  onBlur(): void {
    this.onTouched();
  }

  writeValue(v: string | null): void {
    this.value.set(v ?? '');
  }
  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
}
