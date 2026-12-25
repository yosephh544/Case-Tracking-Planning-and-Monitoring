import { Component, inject, signal, ViewEncapsulation } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-office-login',
  standalone: false,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
  encapsulation: ViewEncapsulation.None,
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
