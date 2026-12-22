import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { Examples, Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-track',
  standalone: false,
  templateUrl: './track.component.html',
  styleUrl: './track.component.css',
})
export class TrackComponent {
  private readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);

  readonly form = inject(FormBuilder).nonNullable.group({
    caseNumber: ['', [Validators.required, Validators.pattern(Patterns.caseNumber)]],
    nationalId: ['', [Validators.required, Validators.pattern(Patterns.nationalId)]],
  });
  readonly appName = environment.appName;
  readonly limits = Limits;
  readonly examples = Examples;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeTab = signal<'track' | 'request'>('track');
  readonly journey = [
    { label: 'Submitted', icon: 'send' },
    { label: 'In review', icon: 'search' },
    { label: 'Decision', icon: 'file-text' },
    { label: 'Complete', icon: 'check-circle' },
  ] as const;

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;

    this.loading.set(true);
    this.error.set(null);
    try {
      const { caseNumber, nationalId } = this.form.getRawValue();
      await this.publicAccess.verify(caseNumber, nationalId);
      await this.router.navigate(['/track/status']);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
