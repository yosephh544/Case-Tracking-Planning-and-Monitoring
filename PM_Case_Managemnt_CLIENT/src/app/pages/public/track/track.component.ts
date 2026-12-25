import { Component, inject, signal, ViewEncapsulation } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { Examples, Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';

@Component({
  selector: 'app-track',
  standalone: false,
  templateUrl: './track.component.html',
  styleUrl: './track.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class TrackComponent {
  private readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);

  readonly form = inject(FormBuilder).nonNullable.group({
    caseNumber: [
      '',
      [Validators.required, Validators.maxLength(Limits.caseNumber), Validators.pattern(Patterns.caseNumber)],
    ],
    phoneNumber: [
      '',
      [Validators.required, Validators.maxLength(Limits.phoneNumber), Validators.pattern(Patterns.phoneNumber)],
    ],
  });
  readonly limits = Limits;
  readonly examples = Examples;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeTab = signal<'track' | 'request'>('track');

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;

    this.loading.set(true);
    this.error.set(null);
    try {
      const { caseNumber, phoneNumber } = this.form.getRawValue();
      await this.publicAccess.verify(caseNumber, phoneNumber);
      await this.router.navigate(['/track/status']);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
