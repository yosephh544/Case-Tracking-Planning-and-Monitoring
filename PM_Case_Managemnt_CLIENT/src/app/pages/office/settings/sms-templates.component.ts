import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Examples, Limits, smsSegments } from '../../../shared/limits';
import { ApiError, PagedResult } from '../../../shared/models/api-response';
import { SmsMessage, SmsOverview, SmsStatus, SmsTemplate, SmsTestResult } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';
import { ethiopianMobile, normalizeEthiopianMobile } from '../../../shared/validators';

interface Row {
  saved: SmsTemplate;
  draft: string;
  editing: boolean;
  saving: boolean;
  toggling: boolean;
  error: string | null;
  testOpen: boolean;
  testing: boolean;
  testResult: SmsTestResult | null;
}

type Tab = 'templates' | 'messages';

// FR-07: the SMS applicants receive at each case step, the gateway status, and the delivery log.
@Component({
  selector: 'app-sms-templates',
  standalone: false,
  templateUrl: './sms-templates.component.html',
  styleUrl: './sms-templates.component.css',
})
export class SmsTemplatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly limits = Limits;
  readonly examples = Examples;
  readonly segments = smsSegments;

  readonly tab = signal<Tab>('templates');
  readonly overview = signal<SmsOverview | null>(null);
  readonly rows = signal<Row[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly flash = signal<string | null>(null);

  // One phone number for every test send on this page.
  readonly testPhone = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(Limits.phoneNumber), ethiopianMobile],
  });

  // ---- Messages tab ----
  readonly statuses: SmsStatus[] = ['Pending', 'Sent', 'Failed'];
  readonly messageFilter = signal({ page: 1, pageSize: 20, search: '', status: '' });
  readonly messages = signal<PagedResult<SmsMessage> | null>(null);
  readonly messagesLoading = signal(false);
  readonly retrying = signal<string | null>(null);
  readonly expanded = signal<string | null>(null);
  readonly activeCount = computed(() => this.rows().filter((r) => r.saved.isActive).length);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private flashTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.searchTimer);
      clearTimeout(this.flashTimer);
    });
  }

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const overview = await firstValueFrom(this.api.get<SmsOverview>('/v1/admin/sms-templates'));
      this.overview.set(overview);
      this.rows.set(overview.templates.map((t) => this.toRow(t)));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load SMS templates.');
    } finally {
      this.loading.set(false);
    }
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'messages' && !this.messages()) void this.loadMessages();
  }

  // ---- Templates ----

  edit(key: string): void {
    this.patch(key, (r) => ({ editing: true, draft: r.saved.body, error: null, testResult: null }));
  }

  cancel(key: string): void {
    this.patch(key, (r) => ({ editing: false, draft: r.saved.body, error: null, testOpen: false, testResult: null }));
  }

  setDraft(key: string, draft: string): void {
    this.patch(key, () => ({ draft, error: null }));
  }

  resetToDefault(key: string): void {
    this.patch(key, (r) => ({ draft: r.saved.defaultBody, error: null }));
  }

  // Inserts at the caret so admins can build the sentence in order.
  insertPlaceholder(key: string, placeholder: string, box: HTMLTextAreaElement): void {
    const start = box.selectionStart ?? box.value.length;
    const end = box.selectionEnd ?? start;
    const before = box.value.slice(0, start);
    const after = box.value.slice(end);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${pad}${placeholder}${after}`;
    if (next.length > Limits.smsBody) return;
    this.patch(key, () => ({ draft: next, error: null }));
    const caret = start + pad.length + placeholder.length;
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(caret, caret);
    });
  }

  preview(text: string): string {
    const values = this.overview()?.sampleValues ?? {};
    return text
      .replace(/\{[^{}]*\}/g, (m) => values[m] ?? '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  async save(row: Row): Promise<void> {
    const body = row.draft.trim();
    if (!body) {
      this.patch(row.saved.key, () => ({ error: 'Enter the message text.' }));
      return;
    }
    this.patch(row.saved.key, () => ({ saving: true, error: null }));
    try {
      const saved = await this.put(row.saved, body, row.saved.isActive);
      this.patch(row.saved.key, () => ({ saved, draft: saved.body, editing: false, saving: false, testOpen: false }));
      this.showFlash(`${saved.description} saved.`);
    } catch (e) {
      this.patch(row.saved.key, () => ({ saving: false, error: this.message(e, 'Could not save the template.') }));
    }
  }

  // The switch saves at once, using the saved text (not an unsaved draft).
  async toggle(row: Row, isActive: boolean): Promise<void> {
    this.patch(row.saved.key, () => ({ toggling: true, error: null }));
    try {
      const saved = await this.put(row.saved, row.saved.body, isActive);
      this.patch(row.saved.key, (r) => ({ saved, toggling: false, draft: r.editing ? r.draft : saved.body }));
      this.showFlash(`${saved.description} ${isActive ? 'turned on' : 'turned off'}.`);
    } catch (e) {
      this.patch(row.saved.key, () => ({ toggling: false, error: this.message(e, 'Could not update the template.') }));
    }
  }

  openTest(key: string): void {
    this.patch(key, (r) => ({ testOpen: !r.testOpen, testResult: null }));
  }

  async sendTest(row: Row): Promise<void> {
    this.testPhone.markAsTouched();
    if (this.testPhone.invalid) return;
    const body = row.draft.trim();
    if (!body) {
      this.patch(row.saved.key, () => ({ error: 'Enter the message text.' }));
      return;
    }
    this.patch(row.saved.key, () => ({ testing: true, testResult: null, error: null }));
    try {
      const result = await firstValueFrom(
        this.api.post<SmsTestResult>(`/v1/admin/sms-templates/${encodeURIComponent(row.saved.key)}/test`, {
          phoneNumber: normalizeEthiopianMobile(this.testPhone.value) ?? this.testPhone.value.trim(),
          body,
        }),
      );
      this.patch(row.saved.key, () => ({ testing: false, testResult: result }));
      if (this.messages()) void this.loadMessages();
    } catch (e) {
      this.patch(row.saved.key, () => ({ testing: false, error: this.message(e, 'Could not send the test message.') }));
    }
  }

  // ---- Messages ----

  applyMessages(change: Partial<{ page: number; search: string; status: string }>): void {
    this.messageFilter.update((f) => ({ ...f, page: 1, ...change }));
    void this.loadMessages();
  }

  onSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const search = value.trim();
      if (search !== this.messageFilter().search) this.applyMessages({ search });
    }, 350);
  }

  async loadMessages(): Promise<void> {
    this.messagesLoading.set(true);
    try {
      this.messages.set(await firstValueFrom(this.api.getPaged<SmsMessage>('/v1/admin/sms-messages', this.messageFilter())));
    } catch (e) {
      this.error.set(this.message(e, 'Could not load sent messages.'));
    } finally {
      this.messagesLoading.set(false);
    }
  }

  async retry(m: SmsMessage): Promise<void> {
    this.retrying.set(m.id);
    try {
      const updated = await firstValueFrom(this.api.post<SmsMessage>(`/v1/admin/sms-messages/${m.id}/retry`));
      this.messages.update((page) => page && { ...page, items: page.items.map((x) => (x.id === m.id ? updated : x)) });
    } catch (e) {
      this.error.set(this.message(e, 'Could not queue the message again.'));
    } finally {
      this.retrying.set(null);
    }
  }

  toggleExpanded(id: string): void {
    this.expanded.update((current) => (current === id ? null : id));
  }

  /** 251911000000 → 0911 000 000 */
  localPhone(phone: string): string {
    const local = phone.startsWith('251') ? `0${phone.slice(3)}` : phone;
    return local.length === 10 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : local;
  }

  statusLabel(m: SmsMessage): string {
    if (m.status === 'Sent') return m.provider === 'Log' ? 'Logged' : 'Sent';
    if (m.status === 'Pending') return m.attempts ? 'Retrying' : 'Queued';
    return 'Failed';
  }

  statusTone(m: SmsMessage): string {
    if (m.status === 'Failed') return 'status-danger';
    if (m.status === 'Pending') return 'status-warning';
    return m.provider === 'Log' ? '' : 'status-active';
  }

  private async put(t: SmsTemplate, body: string, isActive: boolean): Promise<SmsTemplate> {
    return firstValueFrom(
      this.api.put<SmsTemplate>(`/v1/admin/sms-templates/${encodeURIComponent(t.key)}`, {
        body,
        isActive,
        rowVersion: t.rowVersion,
      }),
    );
  }

  private toRow(t: SmsTemplate): Row {
    return {
      saved: t,
      draft: t.body,
      editing: false,
      saving: false,
      toggling: false,
      error: null,
      testOpen: false,
      testing: false,
      testResult: null,
    };
  }

  private patch(key: string, change: (row: Row) => Partial<Row>): void {
    this.rows.update((list) => list.map((r) => (r.saved.key === key ? { ...r, ...change(r) } : r)));
  }

  private showFlash(text: string): void {
    clearTimeout(this.flashTimer);
    this.flash.set(text);
    this.flashTimer = setTimeout(() => this.flash.set(null), 3000);
  }

  private message(e: unknown, fallback: string): string {
    return e instanceof ApiError ? e.message : fallback;
  }
}
