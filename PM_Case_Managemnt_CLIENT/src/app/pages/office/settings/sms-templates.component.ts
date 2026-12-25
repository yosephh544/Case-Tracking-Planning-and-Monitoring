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
  templateUrl: './sms-templates.component.html',
  styleUrl: './sms-templates.component.css',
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
