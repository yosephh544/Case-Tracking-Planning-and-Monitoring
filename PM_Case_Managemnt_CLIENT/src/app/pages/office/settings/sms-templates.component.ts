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
          <span class="eyebrow">CONFIGURATION</span>
          <h1>SMS templates</h1>
          <p>Text sent to customers at each step. Placeholders are filled in when the SMS is sent.</p>
        </div>
      </header>
      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }
      @for (t of drafts(); track t.key) {
        <section class="panel" [attr.aria-labelledby]="'sms-' + $index">
          <div class="panel-heading">
            <div>
              <h2 [id]="'sms-' + $index">{{ t.description }}</h2>
              <p class="field-hint"><code>{{ t.key }}</code>{{ t.isCustomized ? '' : ' · using the default text' }}</p>
            </div>
            <label class="role-option">
              <input type="checkbox" [checked]="t.isActive" (change)="patch(t.key, { isActive: $any($event.target).checked })" />
              <span>Send this SMS</span>
            </label>
          </div>
          <label class="sr-only" [for]="'body-' + $index">Message text</label>
          <textarea
            class="input body"
            rows="3"
            [attr.maxlength]="limits.smsBody"
            [id]="'body-' + $index"
            [value]="t.body"
            (input)="patch(t.key, { body: $any($event.target).value })"
          ></textarea>
          <div class="foot">
            <span class="field-hint">
              {{ t.body.length }} / {{ limits.smsBody }} characters · about {{ segments(t.body) }} SMS · placeholders:
              @for (p of t.placeholders; track p) {
                <code>{{ p }}</code>{{ $last ? '' : ', ' }}
              }
            </span>
            <button class="primary-button" type="button" [disabled]="t.saving" (click)="save(t)">{{ t.saving ? 'Saving…' : 'Save' }}</button>
          </div>
          @if (t.message) {
            <app-alert [type]="t.failed ? 'error' : 'success'">{{ t.message }}</app-alert>
          }
        </section>
      }
    </div>
  `,
  styleUrls: ['../admin-page.css'],
  styles: `
    .body { width: 100%; min-height: 5.5rem; padding: 0.7rem 0.8rem; resize: vertical; font: inherit; }
    .foot { display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; align-items: center; margin-top: 0.8rem; }
    code { background: #eef2f7; padding: 0.05rem 0.35rem; border-radius: 5px; }
  `,
})
export class SmsTemplatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly limits = Limits;
  readonly drafts = signal<Draft[]>([]);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.get<SmsTemplate[]>('/v1/admin/sms-templates'));
      this.drafts.set(list.map((t) => ({ ...t, saving: false, message: null, failed: false })));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load templates.');
    }
  }

  segments(body: string): number {
    return body.length <= SmsSegment.single ? 1 : Math.ceil(body.length / SmsSegment.multipart);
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
