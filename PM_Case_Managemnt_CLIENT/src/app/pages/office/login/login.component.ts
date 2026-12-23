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
          <app-theme-toggle />
        </div>
      </header>

      <main class="portal-main">
        <section class="track-stage staff-stage" aria-labelledby="login-title">
          <div class="track-copy">
            <app-brand class="visual-brand" link="/office/login" subtitle="Staff workspace" tone="light" />
            <h1>Your workday, <span>in plain sight.</span></h1>
            <svg class="login-building" viewBox="0 0 640 360" fill="none" aria-hidden="true">
              <path d="M48 334V168L220 108V334" fill="rgba(255,255,255,.12)" />
              <path d="M220 334V70L488 134V334" fill="rgba(255,255,255,.16)" />
              <path d="M488 334V154L594 185V334" fill="rgba(255,255,255,.1)" />
              <path d="M220 70L488 134M220 108L488 172M220 334V70L488 134V334M488 154L594 185V334" stroke="rgba(255,255,255,.42)" stroke-width="3" />
              @for (x of [266, 328, 390, 452]; track x) {
                @for (y of [146, 198, 250, 302]; track y) {
                  <rect [attr.x]="x" [attr.y]="y" width="28" height="38" rx="3" fill="rgba(12,35,92,.34)" />
                  <rect [attr.x]="x + 5" [attr.y]="y + 5" width="18" height="28" rx="2" fill="rgba(213,232,255,.28)" />
                }
              }
            </svg>
            <p class="visual-footer"><app-icon name="shield-check" />Secure. Reliable. Citizen-centered.</p>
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

            <form class="stack" [formGroup]="form" (ngSubmit)="submit()" novalidate>
              @if (error()) {
                <app-alert type="error">{{ error() }}</app-alert>
              }
              <app-form-field
                label="Employee email or ID"
                icon="user"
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
                <app-icon name="lock" />
                <span>Sign in to workspace</span>
                <app-icon name="arrow-right" class="button-arrow" />
              </app-button>
            </form>

            <a class="portal-link" [href]="publicPortalUrl" target="_blank" rel="noopener">
              <span><app-icon name="globe" />Open the public service portal</span>
              <app-icon name="arrow-up-right" />
            </a>
          </section>
        </section>
      </main>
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
