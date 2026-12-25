import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { map, startWith } from 'rxjs/operators';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { TenantSettings } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

@Component({
  selector: 'app-organization-settings',
  standalone: false,
  templateUrl: './organization-settings.component.html',
  styleUrl: './organization-settings.component.css',
})
export class OrganizationSettingsComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly limits = Limits;
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(Limits.name)]],
    code: [{ value: '', disabled: true }],
    smsSenderId: ['', Validators.pattern(Patterns.smsSenderId)],
  });
  readonly preview = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { initialValue: this.form.getRawValue() },
  );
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
