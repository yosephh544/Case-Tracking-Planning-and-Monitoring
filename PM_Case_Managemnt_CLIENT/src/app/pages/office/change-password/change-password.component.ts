import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { startWith } from 'rxjs/operators';
import { AuthService } from '../../../auth/auth.service';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { matchOther, strongPassword } from '../../../shared/validators';

@Component({
  selector: 'app-change-password',
  standalone: false,
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.css',
})
export class ChangePasswordComponent {
  readonly auth = inject(AuthService);
  readonly limits = Limits;
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly form = this.fb.group({
    current: ['', Validators.required],
    password: ['', [Validators.required, strongPassword]],
    confirm: ['', [Validators.required, matchOther('password')]],
  });
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly bars = [1, 2, 3, 4];
  private readonly values = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  readonly rules = computed(() => {
    const value = this.values().password ?? '';
    return [
      { key: 'length', label: `At least ${Limits.passwordMin} characters`, met: value.length >= Limits.passwordMin },
      { key: 'case', label: 'Upper and lower case letters', met: /[a-z]/.test(value) && /[A-Z]/.test(value) },
      { key: 'number', label: 'At least one number', met: /\d/.test(value) },
      { key: 'symbol', label: 'At least one symbol', met: /[^A-Za-z0-9]/.test(value) },
    ];
  });

  readonly metCount = computed(() => this.rules().filter((rule) => rule.met).length);

  readonly strengthTone = computed(() => {
    if (!this.values().password) return 'none';
    const count = this.metCount();
    if (count <= 1) return 'danger';
    if (count === 2) return 'warning';
    if (count === 3) return 'info';
    return 'success';
  });

  readonly strengthLabel = computed(() => {
    const value = this.values().password ?? '';
    if (!value) return 'Enter a new password';
    const count = this.metCount();
    if (count <= 1) return 'Weak';
    if (count === 2) return 'Fair';
    if (count === 3) return 'Good';
    return value.length >= 12 ? 'Very strong' : 'Strong';
  });

  readonly passwordsMatch = computed(() => {
    const { confirm, password } = this.values();
    return !!confirm && confirm === password;
  });

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part[0]).join('') || '?').toUpperCase();
  }

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    this.form.controls.confirm.updateValueAndValidity();
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    this.error.set(null);
    try {
      const { current, password } = this.form.getRawValue();
      await this.auth.changePassword(current, password);
      await this.router.navigate(['/office']);
    } catch (e) {
      this.form.reset();
      this.error.set(e instanceof ApiError ? e.message : 'Could not change the password.');
    } finally {
      this.saving.set(false);
    }
  }
}
