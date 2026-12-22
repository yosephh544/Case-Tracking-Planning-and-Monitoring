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
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Your account</p>
          <h1>Change password</h1>
          <p>Your password is hashed in the browser before it is sent.</p>
        </div>
      </header>

      <div class="password-grid">
        <section class="panel editor" aria-labelledby="password-form-title">
          <div class="panel-heading">
            <div class="heading-with-icon">
              <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="key" /></span>
              <div>
                <p class="eyebrow">Account security</p>
                <h2 id="password-form-title">Set a new password</h2>
              </div>
            </div>
          </div>

          @if (auth.user()?.mustChangePassword) {
            <div class="banner-wrap">
              <app-alert type="info">Your password was set by an administrator. Choose your own password to continue.</app-alert>
            </div>
          }

          <form class="stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            @if (error()) {
              <app-alert type="error">{{ error() }}</app-alert>
            }

            <app-form-field
              label="Current password"
              icon="lock"
              type="password"
              formControlName="current"
              autocomplete="current-password"
              [maxlength]="limits.passwordMax"
            />
            <app-form-field
              label="New password"
              icon="key"
              type="password"
              formControlName="password"
              autocomplete="new-password"
              [maxlength]="limits.passwordMax"
              [hint]="'At least ' + limits.passwordMin + ' characters with upper and lower case letters, a number and a symbol.'"
            />
            <app-form-field
              label="Confirm new password"
              icon="shield-check"
              type="password"
              formControlName="confirm"
              autocomplete="new-password"
              [maxlength]="limits.passwordMax"
            />

            @if (values().confirm) {
              <p class="match-note" [class.match-ok]="passwordsMatch()" aria-live="polite">
                <app-icon [name]="passwordsMatch() ? 'check-circle' : 'alert-circle'" />
                {{ passwordsMatch() ? 'The new passwords match.' : 'The new passwords do not match yet.' }}
              </p>
            }

            <div class="form-actions">
              <a class="btn btn-outline" routerLink="/office">Cancel</a>
              <app-button type="submit" [loading]="saving()">
                <app-icon name="shield-check" />
                Change password
              </app-button>
            </div>
          </form>
        </section>

        <div class="side-stack">
          <section class="panel strength-card" aria-labelledby="strength-title">
            <div class="card-head">
              <div>
                <p class="eyebrow">Password strength</p>
                <h2 id="strength-title" aria-live="polite">{{ strengthLabel() }}</h2>
              </div>
              <span class="strength-badge" [class]="'tone-' + strengthTone()">{{ metCount() }} / 4</span>
            </div>

            <div class="strength-meter" aria-hidden="true">
              @for (bar of bars; track bar) {
                <span [class]="bar <= metCount() ? 'bar filled strength-' + strengthTone() : 'bar'"></span>
              }
            </div>

            <ul class="rules">
              @for (rule of rules(); track rule.key) {
                <li class="rule" [class.met]="rule.met">
                  <span class="rule-dot" aria-hidden="true">
                    @if (rule.met) {
                      <app-icon name="check" />
                    }
                  </span>
                  <span class="rule-label">{{ rule.label }}</span>
                  <span class="sr-only">{{ rule.met ? 'Met' : 'Not met' }}</span>
                </li>
              }
            </ul>
          </section>

          @if (auth.user(); as user) {
            <section class="panel account-card" aria-labelledby="account-title">
              <div class="card-head">
                <div>
                  <p class="eyebrow">Signed in as</p>
                  <h2 id="account-title">Your account</h2>
                </div>
              </div>
              <div class="account-head">
                <span class="avatar" aria-hidden="true">{{ initials(user.fullName) }}</span>
                <div class="account-copy">
                  <strong>{{ user.fullName }}</strong>
                  <span>&#64;{{ user.username }}</span>
                </div>
              </div>
              <dl class="account-meta">
                <div>
                  <dt><app-icon name="building" />Organization unit</dt>
                  <dd>{{ user.orgUnitName }}</dd>
                </div>
                <div>
                  <dt><app-icon name="shield-check" />Roles</dt>
                  <dd>{{ user.roles.length ? user.roles.join(', ') : '—' }}</dd>
                </div>
              </dl>
              <p class="security-note">
                <app-icon name="lock" />
                <span>Passwords are hashed in your browser. The server only receives the hash.</span>
              </p>
            </section>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    .password-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
      align-items: start;
      gap: 1.25rem;
    }

    .heading-with-icon {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 0.8rem;
    }

    .heading-with-icon > div {
      min-width: 0;
    }

    .banner-wrap {
      display: block;
      margin-bottom: 1rem;
    }

    form app-form-field {
      display: block;
    }

    .side-stack {
      display: grid;
      gap: 1rem;
    }

    .strength-card,
    .account-card {
      display: grid;
      gap: 0.9rem;
    }

    .card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .card-head h2 {
      margin-top: 0.25rem;
      font-size: 1.15rem;
      text-transform: capitalize;
    }

    .strength-card .card-head h2 {
      text-transform: none;
    }

    .strength-badge {
      display: inline-flex;
      min-height: 28px;
      align-items: center;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: var(--surface-muted);
      color: var(--text-secondary);
      font-size: 0.74rem;
      font-weight: 750;
      white-space: nowrap;
      transition:
        background-color var(--t-base) ease,
        color var(--t-base) ease;
    }

    .strength-badge.tone-danger { background: var(--danger-soft); color: var(--danger); }
    .strength-badge.tone-warning { background: var(--warning-soft); color: var(--warning); }
    .strength-badge.tone-info { background: var(--primary-soft); color: var(--primary-strong); }
    .strength-badge.tone-success { background: var(--success-soft); color: var(--success); }

    .strength-meter {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0.35rem;
    }

    .bar {
      height: 7px;
      border-radius: 999px;
      background: var(--surface-muted);
      transition: background-color var(--t-base) ease, transform var(--t-base) var(--ease-out);
      transform-origin: left;
    }

    .bar.filled {
      transform: scaleY(1.15);
    }

    .bar.strength-danger { background: var(--danger); }
    .bar.strength-warning { background: var(--warning); }
    .bar.strength-info { background: var(--primary); }
    .bar.strength-success { background: var(--success); }

    .rules {
      display: grid;
      gap: 0.45rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .rule {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      color: var(--muted);
      font-size: 0.82rem;
      transition: color var(--t-fast) ease;
    }

    .rule.met {
      color: var(--text);
      font-weight: 600;
    }

    .rule-dot {
      display: grid;
      width: 20px;
      height: 20px;
      flex: 0 0 20px;
      place-items: center;
      border: 1.5px solid var(--border-strong);
      border-radius: 50%;
      background: var(--surface);
      color: #fff;
      font-size: 12px;
      transition:
        background-color var(--t-fast) ease,
        border-color var(--t-fast) ease;
    }

    .rule.met .rule-dot {
      border-color: var(--success);
      background: var(--success);
    }

    .account-head {
      display: flex;
      align-items: center;
      gap: 0.7rem;
    }

    .avatar {
      display: grid;
      width: 42px;
      height: 42px;
      flex: 0 0 42px;
      place-items: center;
      border-radius: 13px;
      background: linear-gradient(145deg, var(--primary-soft), var(--accent-soft));
      color: var(--primary-strong);
      font-size: 0.8rem;
      font-weight: 800;
    }

    .account-copy {
      display: grid;
      min-width: 0;
      gap: 0.1rem;
    }

    .account-copy strong {
      color: var(--text);
      font-size: 0.9rem;
      overflow-wrap: anywhere;
    }

    .account-copy span {
      color: var(--muted);
      font-size: 0.78rem;
      overflow-wrap: anywhere;
    }

    .account-meta {
      display: grid;
      gap: 0.6rem;
      margin: 0;
      padding: 0.8rem 0.9rem;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--surface-soft);
    }

    .account-meta div {
      display: grid;
      gap: 0.15rem;
    }

    .account-meta dt {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      color: var(--muted);
      font-size: 0.7rem;
      font-weight: 750;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .account-meta dt app-icon {
      font-size: 13px;
    }

    .account-meta dd {
      margin: 0;
      color: var(--text);
      font-size: 0.84rem;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .security-note {
      display: flex;
      align-items: flex-start;
      gap: 0.45rem;
      margin: 0;
      color: var(--muted);
      font-size: 0.77rem;
      line-height: 1.5;
    }

    .security-note app-icon {
      flex: 0 0 auto;
      margin-top: 0.12rem;
      color: var(--success);
      font-size: 15px;
    }

    .match-note {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      margin: 0;
      color: var(--danger);
      font-size: 0.8rem;
      font-weight: 550;
      animation: fade-in var(--t-fast) ease both;
    }

    .match-note app-icon {
      font-size: 15px;
    }

    .match-note.match-ok {
      color: var(--success);
    }

    @media (max-width: 920px) {
      .password-grid {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 460px) {
      .form-actions > a {
        width: 100%;
      }
    }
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
