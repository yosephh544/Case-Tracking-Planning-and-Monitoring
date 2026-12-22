import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { Examples, Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-office-login',
  standalone: false,
  template: `
    <div class="public-shell staff-auth-shell">
      <div class="shell-bg" aria-hidden="true">
        <span class="glow glow-a"></span>
        <span class="glow glow-b"></span>
        <span class="dots"></span>
        <svg class="route-art" viewBox="0 0 900 620" fill="none">
          <path d="M-40 488C150 488 198 348 358 348s214 114 366 114 188-88 248-184" />
          <circle cx="126" cy="474" r="6" />
          <circle cx="358" cy="348" r="7" />
          <circle cx="724" cy="462" r="6" />
        </svg>
      </div>

      <header class="shell-header">
        <app-brand link="/office/login" subtitle="Staff workspace" />
        <div class="header-actions">
          <span class="shell-chip staff-chip"><span class="chip-dot" aria-hidden="true"></span>Authorized staff only</span>
          <app-theme-toggle />
        </div>
      </header>

      <main class="portal-main">
        <section class="track-stage staff-stage" aria-labelledby="login-title">
          <div class="track-copy">
            <p class="stage-kicker"><span class="kicker-ping" aria-hidden="true"></span>Staff workspace, made simple</p>
            <h1>Your workday, <span>in plain sight.</span></h1>
            <p class="stage-lead">
              Sign in to manage service requests, coordinate your teams, and keep every case moving toward resolution.
            </p>

            <ol class="journey" aria-label="How your staff workspace flows">
              @for (step of journey; track step.label; let i = $index) {
                <li [class.done]="i === 0" [class.active]="i === 1">
                  <span class="journey-node" aria-hidden="true"><app-icon [name]="step.icon" /></span>
                  <span class="journey-step">{{ step.label }}</span>
                </li>
              }
            </ol>
            <p class="journey-caption">Your role and organization unit shape exactly what you see and can act on.</p>

            <ul class="trust-row">
              <li><app-icon name="shield-check" />Role-based access</li>
              <li><app-icon name="history" />Traceable actions</li>
              <li><app-icon name="layers" />Scoped workspace</li>
            </ul>
          </div>

          <section class="access-card staff-access-card" aria-labelledby="login-title">
            <header class="pass-head">
              <div class="pass-title">
                <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="shield-check" /></span>
                <div>
                  <p class="eyebrow">Staff sign in</p>
                  <h2 id="login-title">Welcome back</h2>
                </div>
              </div>
              <span class="pass-stamp"><app-icon name="lock" />Private</span>
            </header>
            <p class="pass-intro">Enter your employee credentials to open your organization workspace.</p>

            <div class="access-hint">
              <app-icon name="info" />
              <p><strong>Staff access only:</strong> Use the account issued by your administrator. Access follows your assigned unit.</p>
            </div>

            <form class="stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
              @if (error()) {
                <app-alert type="error">{{ error() }}</app-alert>
              }
              <app-form-field
                label="Employee email or ID"
                icon="id-card"
                formControlName="username"
                [placeholder]="'e.g. ' + examples.username"
                autocomplete="username"
                [maxlength]="limits.username"
              />
              <app-form-field
                label="Password"
                icon="lock"
                type="password"
                formControlName="password"
                autocomplete="current-password"
                [maxlength]="limits.passwordMax"
              />
              <app-button type="submit" [loading]="loading()" block>
                <app-icon name="shield-check" />
                Sign in to workspace
                <app-icon name="arrow-right" class="button-arrow" />
              </app-button>
            </form>

            <p class="privacy-note">
              <app-icon name="lock" />
              Private staff access. Your session stays protected and every action is recorded for review.
            </p>

            <a class="portal-link" [href]="publicPortalUrl" target="_blank" rel="noopener">
              <span><app-icon name="globe" />Open the public service portal</span>
              <app-icon name="arrow-up-right" />
            </a>
          </section>
        </section>
      </main>

      <footer class="shell-footer">
        <span>Authorized staff only &middot; Private workspace</span>
        <span class="footer-brand">{{ appName }}</span>
      </footer>
    </div>
  `,
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.maxLength(Limits.username), Validators.pattern(Patterns.username)]],
    password: ['', [Validators.required, Validators.maxLength(Limits.passwordMax)]],
  });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly publicPortalUrl = environment.publicPortalUrl;
  readonly appName = environment.appName;
  readonly limits = Limits;
  readonly examples = Examples;
  readonly journey = [
    { label: 'Sign in', icon: 'lock' },
    { label: 'Review', icon: 'search' },
    { label: 'Act', icon: 'bolt' },
    { label: 'Resolve', icon: 'check-circle' },
  ] as const;

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;

    this.loading.set(true);
    this.error.set(null);
    try {
      const { username, password } = this.form.getRawValue();
      await this.auth.login(username, password);
      await this.router.navigateByUrl(this.safeReturnUrl());
    } catch (e) {
      this.form.controls.password.reset();
      this.error.set(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  // Only same-app office paths, so a crafted link can't bounce the user to another site.
  private safeReturnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    return url.startsWith('/office') && !url.startsWith('//') ? url : '/office';
  }
}
