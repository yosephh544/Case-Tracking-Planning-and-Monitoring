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
    <main class="employee-portal">
      <aside class="employee-story">
        <svg class="employee-network" viewBox="0 0 720 900" fill="none" aria-hidden="true">
          <path d="M470 0v134h-80v108h-94v123m424-292H590v104h-84v106H402m318 79H610v105h-94v109H398M0 670h118v-82h102v-96h94" />
        </svg>
        <div class="employee-story-content">
          <a class="employee-brand" href="/" [attr.aria-label]="appName + ' employee portal'">
            <span class="employee-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <path d="M16 2.5 29 10v12L16 29.5 3 22V10L16 2.5Z" fill="currentColor" />
                <path d="M11 11h10v10H11z" fill="#fff" />
                <path d="M14 14h10v10H14z" fill="#B8AAFF" />
              </svg>
            </span>
            <span>{{ appName }}</span>
          </a>
          <div class="employee-story-copy">
            <p class="employee-kicker">INTERNAL MANAGEMENT PORTAL</p>
            <h1>One workspace for better public service.</h1>
            <p>Tools for authorized teams to coordinate cases, reviews, and service delivery.</p>
            <div class="access-summary">
              <span><strong>Role-based staff access</strong><small>Workspaces and permissions are assigned to your account.</small></span>
            </div>
          </div>
        </div>
      </aside>

      <section class="employee-main">
        <div class="login-column">
          <div class="login-brand">
            <span class="login-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <path d="M16 2.5 29 10v12L16 29.5 3 22V10L16 2.5Z" fill="currentColor" />
                <path d="M11 11h10v10H11z" fill="#fff" />
                <path d="M14 14h10v10H14z" fill="#4d55b5" />
              </svg>
            </span>
            <span><strong>{{ appName }}</strong><small>Office &amp; Administration Portal</small></span>
          </div>

          <section class="employee-card card" aria-labelledby="login-title">
            <div class="login-heading">
              <span class="login-label">EMPLOYEE ACCESS</span>
              <h2 id="login-title">Sign in to your workspace</h2>
              <p>Enter your employee credentials to continue.</p>
            </div>

            <form class="stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
              @if (error()) {
                <app-alert type="error">{{ error() }}</app-alert>
              }
              <app-form-field
                label="Employee email or ID"
                formControlName="username"
                [placeholder]="'e.g. ' + examples.username"
                autocomplete="username"
                [maxlength]="limits.username"
              />
              <app-form-field
                label="Password"
                type="password"
                formControlName="password"
                autocomplete="current-password"
                [maxlength]="limits.passwordMax"
              />
              <app-button type="submit" [loading]="loading()" block>Sign in to workspace</app-button>
            </form>

            <div class="secure-note">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <rect x="4" y="8.5" width="12" height="9" rx="2" />
                <path d="M6.5 8.5V6a3.5 3.5 0 0 1 7 0v2.5m-3.5 3v2" />
              </svg>
              <p>Private staff access. Your permissions follow your assigned organization unit.</p>
            </div>
          </section>

          <p class="public-link">Looking for a submitted case? <a [href]="publicPortalUrl" target="_blank" rel="noopener">Open the public service portal</a></p>
        </div>
      </section>
    </main>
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
