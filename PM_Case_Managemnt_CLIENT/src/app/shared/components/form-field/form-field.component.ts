import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NgControl, Validators } from '@angular/forms';
import { IconName } from '../icon/icon.component';

let nextId = 0;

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
    const v = (event.target as HTMLInputElement).value;
    this.value.set(v);
    this.onChange(v);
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
