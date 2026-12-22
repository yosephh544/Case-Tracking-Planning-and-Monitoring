import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Limits, SmsSegment } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { SmsTemplate } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

interface Draft extends SmsTemplate {
  saving: boolean;
  message: string | null;
  failed: boolean;
}

// FR-07: the text customers receive at each case step. Event keys are fixed by the system; the text is editable.
@Component({
  selector: 'app-sms-templates',
  standalone: false,
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Configuration</p>
          <h1>SMS templates</h1>
          <p>Text sent to customers at each step. Placeholders are filled in when the SMS is sent.</p>
        </div>
      </header>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      @if (loading()) {
        <section class="panel" aria-busy="true" aria-label="Loading SMS templates">
          @for (row of [1, 2, 3]; track row) {
            <div class="template-card" aria-hidden="true">
              <div class="card-head">
                <span class="skeleton skel-tile"></span>
                <div class="skeleton-lines">
                  <span class="skeleton skeleton-line line-title"></span>
                  <span class="skeleton skeleton-line line-sub"></span>
                </div>
              </div>
              <span class="skeleton skel-body"></span>
            </div>
          }
        </section>
      } @else {
        @for (t of drafts(); track t.key; let i = $index) {
          <section class="panel template-card" [attr.aria-labelledby]="'sms-' + i" [style.animation-delay.ms]="i * 45">
            <div class="panel-heading card-head">
              <div class="title-group">
                <span class="icon-tile tone-amber" aria-hidden="true"><app-icon name="message" /></span>
                <div>
                  <h2 [id]="'sms-' + i">{{ t.description }}</h2>
                  <p class="meta">
                    <code>{{ t.key }}</code>
                    <span [class]="'badge ' + (t.isCustomized ? 'badge-info' : 'badge')">
                      {{ t.isCustomized ? 'Customized' : 'Default text' }}
                    </span>
                  </p>
                </div>
              </div>
              <label class="switch">
                <span class="switch-label">Send this SMS</span>
                <input
                  type="checkbox"
                  role="switch"
                  [checked]="t.isActive"
                  [disabled]="t.saving"
                  (change)="patch(t.key, { isActive: $any($event.target).checked, message: null })"
                />
                <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
              </label>
            </div>

            <div class="editor-wrap">
              <label class="field-label" [for]="'body-' + i">Message text</label>
              <textarea
                class="input body"
                rows="3"
                [attr.maxlength]="limits.smsBody"
                [id]="'body-' + i"
                [value]="t.body"
                [disabled]="t.saving"
                (input)="patch(t.key, { body: $any($event.target).value, message: null })"
              ></textarea>

              <div class="meter-row">
                <div class="meter" aria-hidden="true">
                  <span
                    class="meter-fill"
                    [class.warn]="t.body.length >= limits.smsBody * 0.85"
                    [class.full]="t.body.length >= limits.smsBody"
                    [style.width.%]="Math.min(100, (t.body.length / limits.smsBody) * 100)"
                  ></span>
                </div>
                <span class="field-hint counter" [class.over]="t.body.length >= limits.smsBody">
                  {{ t.body.length }} / {{ limits.smsBody }} characters · about {{ segments(t.body) }} SMS
                </span>
              </div>

              @if (t.placeholders.length) {
                <div class="placeholders">
                  <span class="field-hint">Placeholders:</span>
                  @for (p of t.placeholders; track p) {
                    <button
                      class="placeholder-chip"
                      type="button"
                      [disabled]="t.saving"
                      [attr.aria-label]="'Insert placeholder ' + p"
                      (click)="insertPlaceholder(t, p)"
                    >
                      <app-icon name="plus" />{{ p }}
                    </button>
                  }
                </div>
              }
            </div>

            <div class="foot">
              <span class="field-hint">
                <app-icon name="shield-check" />
                Placeholders are filled automatically when the SMS is sent.
              </span>
              <app-button type="button" [loading]="t.saving" (click)="save(t)">
                <app-icon name="save" />
                Save template
              </app-button>
            </div>

            @if (t.message) {
              <app-alert [type]="t.failed ? 'error' : 'success'">{{ t.message }}</app-alert>
            }
          </section>
        } @empty {
          <section class="panel">
            <div class="empty-state">
              <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="inbox" /></span>
              <strong>No SMS templates</strong>
              <p>There are no SMS templates available to configure.</p>
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: `
    .template-card {
      animation: fade-up var(--t-base) var(--ease-out) both;
    }

    .card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
    }

    .title-group {
      display: flex;
      min-width: 0;
      align-items: flex-start;
      gap: 0.8rem;
    }

    .title-group > div {
      min-width: 0;
    }

    .title-group h2 {
      margin: 0;
    }

    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;
      margin: 0.4rem 0 0 !important;
    }

    .meta code {
      overflow-wrap: anywhere;
    }

    .switch {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 0.55rem;
      min-height: 44px;
      cursor: pointer;
    }

    .switch-label {
      color: var(--text-secondary);
      font-size: 0.82rem;
      font-weight: 650;
      white-space: nowrap;
    }

    .switch input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }

    .switch-track {
      position: relative;
      display: block;
      width: 44px;
      height: 26px;
      border-radius: 999px;
      background: var(--border-strong);
      transition: background-color var(--t-base) ease;
    }

    .switch-thumb {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 4px rgba(15, 31, 51, 0.3);
      transition: transform var(--t-base) var(--ease-spring);
    }

    .switch input:checked + .switch-track {
      background: var(--success);
    }

    .switch input:checked + .switch-track .switch-thumb {
      transform: translateX(18px);
    }

    .switch input:focus-visible + .switch-track {
      outline: 3px solid rgba(36, 87, 230, 0.42);
      outline-offset: 3px;
    }

    .switch input:disabled + .switch-track {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .editor-wrap {
      display: grid;
      gap: 0.45rem;
    }

    .body {
      width: 100%;
      min-height: 6.2rem;
      resize: vertical;
      line-height: 1.55;
    }

    .meter-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
    }

    .meter {
      flex: 1 1 8rem;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--surface-muted);
    }

    .meter-fill {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--primary);
      transition: width var(--t-base) var(--ease-out), background-color var(--t-base) ease;
    }

    .meter-fill.warn { background: var(--warning); }
    .meter-fill.full { background: var(--danger); }

    .counter { margin-left: auto; }
    .counter.over { color: var(--danger); font-weight: 650; }

    .placeholders {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
      margin-top: 0.2rem;
    }

    .placeholder-chip {
      display: inline-flex;
      min-height: 30px;
      align-items: center;
      gap: 0.15rem;
      padding: 0.15rem 0.5rem;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-soft);
      color: var(--text-secondary);
      font-family: var(--font-mono);
      font-size: 0.74rem;
      cursor: pointer;
      transition:
        border-color var(--t-fast) ease,
        background-color var(--t-fast) ease,
        color var(--t-fast) ease;
    }

    .placeholder-chip:hover:not(:disabled) {
      border-color: rgba(36, 87, 230, 0.35);
      background: var(--primary-soft);
      color: var(--primary-strong);
    }

    .placeholder-chip app-icon {
      font-size: 12px;
    }

    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-top: 0.9rem;
      padding-top: 0.9rem;
      border-top: 1px solid var(--border);
    }

    .foot .field-hint {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .foot app-icon {
      font-size: 15px;
    }

    app-alert {
      display: block;
      margin-top: 0.8rem;
    }

    .skel-tile {
      width: 44px;
      height: 44px;
      flex: 0 0 44px;
      border-radius: 14px;
    }

    .skeleton-lines {
      display: grid;
      flex: 1;
      gap: 0.45rem;
    }

    .line-title { width: 40%; }
    .line-sub { width: 24%; }
    .skel-body { display: block; height: 6.2rem; margin-top: 1rem; border-radius: 12px; }

    @media (max-width: 620px) {
      .card-head {
        flex-direction: column;
      }

      .switch {
        align-self: flex-start;
      }

      .foot app-button {
        width: 100%;
      }
    }
  `,
})
export class SmsTemplatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly limits = Limits;
  readonly Math = Math;
  readonly drafts = signal<Draft[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const list = await firstValueFrom(this.api.get<SmsTemplate[]>('/v1/admin/sms-templates'));
      this.drafts.set(list.map((t) => ({ ...t, saving: false, message: null, failed: false })));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load templates.');
    } finally {
      this.loading.set(false);
    }
  }

  segments(body: string): number {
    return body.length <= SmsSegment.single ? 1 : Math.ceil(body.length / SmsSegment.multipart);
  }

  insertPlaceholder(t: Draft, placeholder: string): void {
    if (t.saving) return;
    const body = `${t.body.trimEnd()}${t.body.trim() ? ' ' : ''}${placeholder}`;
    if (body.length > Limits.smsBody) return;
    this.patch(t.key, { body, message: null });
  }

  async save(t: Draft): Promise<void> {
    this.patch(t.key, { saving: true, message: null });
    try {
      const saved = await firstValueFrom(
        this.api.put<SmsTemplate>(`/v1/admin/sms-templates/${encodeURIComponent(t.key)}`, {
          body: t.body,
          isActive: t.isActive,
          rowVersion: t.rowVersion,
        }),
      );
      this.patch(t.key, { ...saved, saving: false, message: 'Saved.', failed: false });
    } catch (e) {
      this.patch(t.key, { saving: false, failed: true, message: e instanceof ApiError ? e.message : 'Could not save.' });
    }
  }

  patch(key: string, change: Partial<Draft>): void {
    this.drafts.update((list) => list.map((d) => (d.key === key ? { ...d, ...change } : d)));
  }
}
