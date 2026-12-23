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
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Configuration</p>
          <h1>Organization settings</h1>
          <p>Organization details used across the system.</p>
        </div>
      </header>

      <div class="settings-grid">
        <section class="panel editor" aria-labelledby="org-settings-title">
          <div class="panel-heading">
            <div class="heading-with-icon">
              <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="building" /></span>
              <div>
                <p class="eyebrow">Organization profile</p>
                <h2 id="org-settings-title">Details</h2>
              </div>
            </div>
          </div>

          <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
            @if (error()) {
              <app-alert type="error">{{ error() }}</app-alert>
            }
            @if (notice()) {
              <app-alert type="success">{{ notice() }}</app-alert>
            }

            <app-form-field
              label="Organization name"
              icon="building"
              formControlName="name"
              autocomplete="organization"
              [maxlength]="limits.name"
            />
            <app-form-field
              label="Organization code"
              icon="hash"
              formControlName="code"
              hint="Used in case numbers. It can't be changed."
            />
            <app-form-field
              label="SMS sender ID"
              icon="message"
              formControlName="smsSenderId"
              autocomplete="off"
              [maxlength]="limits.smsSenderId"
              [patternMessage]="'Use up to ' + limits.smsSenderId + ' letters, digits or spaces.'"
              hint="The name customers see as the SMS sender."
            />

            <div class="form-actions">
              <app-button type="submit" [loading]="saving()">
                <app-icon name="save" />
                Save settings
              </app-button>
            </div>
          </form>
        </section>

        <aside class="panel preview-card" aria-labelledby="sms-preview-title">
          <div class="preview-head">
            <span class="icon-tile tone-teal" aria-hidden="true"><app-icon name="message" /></span>
            <div>
              <p class="eyebrow">SMS identity</p>
              <h2 id="sms-preview-title">Sender preview</h2>
              <p>How customers will recognise your organization in their messages.</p>
            </div>
          </div>

          <div class="phone" aria-live="polite">
            <div class="phone-top">
              <span class="sender-pill">
                <app-icon name="message" />
                {{ preview().smsSenderId || 'Sender ID' }}
              </span>
              <span class="live-chip">Live preview</span>
            </div>
            <div class="bubble">
              <p>Hello, this is <strong>{{ preview().name || 'your organization' }}</strong>.</p>
              <p>Your request has been received and our team will keep you updated.</p>
            </div>
            <span class="bubble-meta">
              Sample message · {{ preview().smsSenderId ? 'sent as ' + preview().smsSenderId : 'set a sender ID to preview it' }}
            </span>
          </div>

          <div class="preview-note">
            <app-icon name="info" />
            <p>Case numbers include the organization code <code>{{ preview().code || '—' }}</code>.</p>
          </div>

          <a class="text-action preview-link" routerLink="/office/config/sms-templates">
            Configure SMS templates
            <app-icon name="arrow-right" />
          </a>
        </aside>
      </div>
    </div>
  `,
  styles: `
    .settings-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.85fr);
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

    form app-form-field {
      display: block;
    }

    .preview-card {
      display: grid;
      gap: 1rem;
      animation: fade-up var(--t-slow) var(--ease-out) 0.12s both;
    }

    .preview-head {
      display: flex;
      align-items: flex-start;
      gap: 0.8rem;
    }

    .preview-head h2 {
      margin: 0.2rem 0 0;
      font-size: 1.15rem;
    }

    .preview-head p:last-child {
      margin: 0.35rem 0 0;
      color: var(--muted);
      font-size: 0.84rem;
      line-height: 1.5;
    }

    .phone {
      display: grid;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 20px;
      background:
        radial-gradient(circle at 100% 0%, rgba(20, 184, 166, 0.12), transparent 45%),
        linear-gradient(160deg, #0b1d35, #122f55);
      color: #fff;
    }

    .phone-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .sender-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.25rem 0.65rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      color: #eaf2ff;
      font-size: 0.76rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .sender-pill app-icon {
      font-size: 14px;
      color: #6fe3d4;
    }

    .live-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      color: #9fb4cf;
      font-size: 0.7rem;
      font-weight: 650;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .live-chip::before {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #3ee0c8;
      content: '';
      animation: pulse-ring 2s ease-out infinite;
    }

    .bubble {
      display: grid;
      gap: 0.45rem;
      padding: 0.85rem 0.95rem;
      border-radius: 16px 16px 16px 4px;
      background: rgba(255, 255, 255, 0.96);
      color: #14273f;
      font-size: 0.85rem;
      line-height: 1.5;
      animation: panel-in var(--t-base) var(--ease-out) both;
    }

    .bubble p {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .bubble strong {
      font-weight: 750;
    }

    .bubble-meta {
      color: #9fb4cf;
      font-size: 0.7rem;
      line-height: 1.4;
      overflow-wrap: anywhere;
    }

    .preview-note {
      display: flex;
      align-items: flex-start;
      gap: 0.45rem;
      padding: 0.7rem 0.8rem;
      border-radius: 12px;
      background: var(--surface-soft);
      color: var(--muted);
      font-size: 0.79rem;
      line-height: 1.45;
    }

    .preview-note app-icon {
      flex: 0 0 auto;
      margin-top: 0.1rem;
      color: var(--primary);
      font-size: 16px;
    }

    .preview-note p {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .preview-link {
      justify-self: start;
      padding-left: 0;
    }

    .preview-link app-icon {
      font-size: 15px;
    }

    @media (max-width: 920px) {
      .settings-grid {
        grid-template-columns: 1fr;
      }
    }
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
