import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { TenantSettings } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

@Component({
  selector: 'app-organization-settings',
  standalone: false,
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <span class="eyebrow">CONFIGURATION</span>
          <h1>Organization settings</h1>
          <p>Organization details used across the system.</p>
        </div>
      </header>
      <section class="panel narrow" aria-label="Organization settings">
        <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (error()) {
            <app-alert type="error">{{ error() }}</app-alert>
          }
          @if (notice()) {
            <app-alert type="success">{{ notice() }}</app-alert>
          }
          <app-form-field label="Organization name" formControlName="name" [maxlength]="limits.name" />
          <app-form-field label="Organization code" formControlName="code" hint="Used in case numbers. It can't be changed." />
          <app-form-field
            label="SMS sender ID"
            formControlName="smsSenderId"
            [maxlength]="limits.smsSenderId"
            [patternMessage]="'Use up to ' + limits.smsSenderId + ' letters, digits or spaces.'"
            hint="The name customers see as the SMS sender."
          />
          <div class="form-actions">
            <button class="primary-button" type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save settings' }}</button>
          </div>
        </form>
      </section>
    </div>
  `,
  styleUrls: ['../admin-page.css'],
  styles: `
    .narrow { max-width: 40rem; }
    .stack { display: grid; gap: 1rem; }
  `,
})
export class OrganizationSettingsComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly limits = Limits;
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(Limits.name)]],
    code: [{ value: '', disabled: true }],
    smsSenderId: ['', Validators.pattern(Patterns.smsSenderId)],
  });
  private rowVersion = '';
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.fill(await firstValueFrom(this.api.get<TenantSettings>('/v1/admin/tenant')));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load settings.');
    }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const v = this.form.getRawValue();
      this.fill(
        await firstValueFrom(
          this.api.put<TenantSettings>('/v1/admin/tenant', {
            name: v.name,
            smsSenderId: v.smsSenderId || null,
            rowVersion: this.rowVersion,
          }),
        ),
      );
      this.notice.set('Settings saved.');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not save settings.');
    } finally {
      this.saving.set(false);
    }
  }

  private fill(t: TenantSettings): void {
    this.rowVersion = t.rowVersion;
    this.form.reset({ name: t.name, code: t.code, smsSenderId: t.smsSenderId ?? '' });
  }
}
