import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { ApiError } from '../../../shared/models/api-response';

// Same rules as PublicAccessRequest on the API.
export const CASE_NUMBER_PATTERN = /^[A-Za-z]{2,5}-\d{4}-\d{4,8}$/;
export const NATIONAL_ID_PATTERN = /^[A-Za-z0-9-]{4,32}$/;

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
    caseNumber: ['', [Validators.required, Validators.pattern(CASE_NUMBER_PATTERN)]],
    nationalId: ['', [Validators.required, Validators.pattern(NATIONAL_ID_PATTERN)]],
  });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeTab = signal<'track' | 'request'>('track');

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
