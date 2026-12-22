import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { matchOther, strongPassword } from '../../../shared/validators';

@Component({
  selector: 'app-change-password',
  standalone: false,
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <span class="eyebrow">YOUR ACCOUNT</span>
          <h1>Change password</h1>
          <p>Your password is hashed in the browser before it is sent.</p>
        </div>
      </header>
      <section class="panel narrow" aria-label="Change password">
        @if (auth.user()?.mustChangePassword) {
          <app-alert type="info">Your password was set by an administrator. Choose your own password to continue.</app-alert>
        }
        <form class="stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          @if (error()) {
            <app-alert type="error">{{ error() }}</app-alert>
          }
          <app-form-field label="Current password" type="password" formControlName="current" autocomplete="current-password" [maxlength]="limits.passwordMax" />
          <app-form-field
            label="New password"
            type="password"
            formControlName="password"
            autocomplete="new-password"
            [maxlength]="limits.passwordMax"
            [hint]="'At least ' + limits.passwordMin + ' characters with upper and lower case letters, a number and a symbol.'"
          />
          <app-form-field label="Confirm new password" type="password" formControlName="confirm" autocomplete="new-password" [maxlength]="limits.passwordMax" />
          <div class="form-actions">
            <button class="primary-button" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Change password' }}</button>
          </div>
        </form>
      </section>
    </div>
  `,
  styleUrls: ['../admin-page.css'],
  styles: `
    .narrow { max-width: 36rem; }
    .stack { display: grid; gap: 1rem; }
  `,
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
