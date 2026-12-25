import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Examples, Limits, smsSegments } from '../../../shared/limits';
import { ApiError, PagedResult } from '../../../shared/models/api-response';
import { SmsEvent, SmsMessage, SmsOverview, SmsStatus, SmsTemplate, SmsTestResult } from '../../../shared/models/admin.models';
import { Language, LanguageLabel } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { ethiopianMobile, normalizeEthiopianMobile } from '../../../shared/validators';

type Tab = 'templates' | 'messages';

// FR-07: SMS templates are configuration like case types: admins add, edit, switch off and delete them.
// The events are fixed (the system raises them); name, case type and text are theirs.
@Component({
  selector: 'app-sms-templates',
  standalone: false,
  templateUrl: './sms-templates.component.html',
  styleUrl: './sms-templates.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class SmsTemplatesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly examples = Examples;
  readonly segments = smsSegments;
  readonly skeletonRows = [1, 2, 3, 4];
  readonly languages = [Language.Amharic, Language.English];
  readonly languageLabel = LanguageLabel;

  readonly tab = signal<Tab>('templates');
  readonly overview = signal<SmsOverview | null>(null);
  readonly templates = signal<SmsTemplate[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly eventFilter = signal('');
  readonly languageFilter = signal('');
  readonly openMenuId = signal<string | null>(null);
  readonly toggling = signal<string | null>(null);

  readonly shown = computed(() => {
    const key = this.eventFilter();
    const language = this.languageFilter();
    return this.templates().filter((t) => (!key || t.eventKey === key) && (!language || t.language === language));
  });

  // ---- Editor ----
  readonly editing = signal<SmsTemplate | null>(null);
  readonly saving = signal(false);
  readonly dialogError = signal<string | null>(null);
  readonly testOpen = signal(false);
  readonly testing = signal(false);
  readonly testResult = signal<SmsTestResult | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    eventKey: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    caseTypeId: new FormControl('', { nonNullable: true }),
    language: new FormControl<Language>(Language.Amharic, { nonNullable: true }),
    body: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.smsBody)] }),
    isActive: new FormControl(true, { nonNullable: true }),
  });
  readonly testPhone = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(Limits.phoneNumber), ethiopianMobile],
  });

  // Zoneless: read form state through signals so the template follows every change.
  private readonly formEvents = toSignal(this.form.events);
  private readonly formValue = computed(() => {
    this.formEvents();
    return this.form.getRawValue();
  });
  readonly selectedEvent = computed<SmsEvent | null>(() => {
    const key = this.formValue().eventKey;
    return this.overview()?.events.find((e) => e.key === key) ?? null;
  });
  readonly body = computed(() => this.formValue().body);
  readonly language = computed(() => this.formValue().language);
  readonly defaultText = computed(() => this.selectedEvent()?.defaultBodies[this.language()] ?? '');
  readonly preview = computed(() => this.render(this.body(), this.language()));
  readonly bodySegments = computed(() => smsSegments(this.preview()));
  readonly isActive = computed(() => this.formValue().isActive);
  readonly eventError = computed(() => {
    this.formEvents();
    const c = this.form.controls.eventKey;
    return c.touched && c.invalid;
  });
  readonly bodyError = computed(() => {
    this.formEvents();
    const c = this.form.controls.body;
    return c.touched && c.invalid;
  });

  // ---- Sent messages ----
  readonly statuses: SmsStatus[] = ['Pending', 'Sent', 'Failed'];
  readonly messageFilter = signal({ page: 1, pageSize: 20, search: '', status: '' });
  readonly messages = signal<PagedResult<SmsMessage> | null>(null);
  readonly messagesLoading = signal(false);
  readonly retrying = signal<string | null>(null);
  readonly expanded = signal<string | null>(null);
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  ngOnInit(): void {
    void this.load();
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.openMenuId.set(null);
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    this.openMenuId.set(null);
  }

  toggleMenu(id: string): void {
    this.openMenuId.update((current) => (current === id ? null : id));
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.resetMessages();
    if (tab === 'messages' && !this.messages()) void this.loadMessages();
  }

  eventFor(key: string): SmsEvent | undefined {
    return this.overview()?.events.find((e) => e.key === key);
  }

  // ---- Templates ----

  openCreate(): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({ name: '', eventKey: '', caseTypeId: '', language: Language.Amharic, body: '', isActive: true });
    this.openDialog();
  }

  openEdit(t: SmsTemplate): void {
    this.resetMessages();
    this.editing.set(t);
    this.form.reset({
      name: t.name,
      eventKey: t.eventKey,
      caseTypeId: t.caseTypeId ?? '',
      language: t.language,
      body: t.body,
      isActive: t.isActive,
    });
    this.openDialog();
  }

  // A copy starts inactive, so it can be pointed at a case type before it clashes with the original.
  openDuplicate(t: SmsTemplate): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({
      name: `${t.name} (copy)`,
      eventKey: t.eventKey,
      caseTypeId: '',
      language: t.language,
      body: t.body,
      isActive: false,
    });
    this.openDialog();
  }

  // Picking an event or language fills the matching default text (and name) unless the admin wrote their own.
  onEventOrLanguageChange(): void {
    const evt = this.selectedEvent();
    if (!evt) return;
    const language = this.form.controls.language.value;
    const events = this.overview()?.events ?? [];
    const body = this.form.controls.body.value.trim();
    const isSomeDefault = events.some((e) => this.languages.some((l) => e.defaultBodies[l] === body));
    if (!body || isSomeDefault) this.form.controls.body.setValue(evt.defaultBodies[language]);
    const name = this.form.controls.name.value.trim();
    const isSomeDefaultName = events.some((e) => name === e.name || name === `${e.name} (Amharic)`);
    if (!name || isSomeDefaultName) {
      this.form.controls.name.setValue(language === Language.Amharic ? `${evt.name} (Amharic)` : evt.name);
    }
  }

  setLanguage(language: Language): void {
    this.form.controls.language.setValue(language);
    this.onEventOrLanguageChange();
  }

  useDefaultText(): void {
    const text = this.defaultText();
    if (text) this.form.controls.body.setValue(text);
  }

  // Inserts at the caret so the sentence can be built in order.
  insertPlaceholder(placeholder: string, box: HTMLTextAreaElement): void {
    const start = box.selectionStart ?? box.value.length;
    const end = box.selectionEnd ?? start;
    const before = box.value.slice(0, start);
    const after = box.value.slice(end);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${pad}${placeholder}${after}`;
    if (next.length > Limits.smsBody) return;
    this.form.controls.body.setValue(next);
    const caret = start + pad.length + placeholder.length;
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(caret, caret);
    });
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  onDialogClosed(): void {
    this.dialogError.set(null);
    this.testOpen.set(false);
    this.testResult.set(null);
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const v = this.form.getRawValue();
    const editing = this.editing();
    const payload = {
      name: v.name.trim(),
      eventKey: v.eventKey,
      caseTypeId: v.caseTypeId || null,
      language: v.language,
      body: v.body.trim(),
      isActive: v.isActive,
    };
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(this.api.put(`/v1/admin/sms-templates/${editing.id}`, { ...payload, rowVersion: editing.rowVersion }));
        this.success.set(`Updated “${payload.name}”.`);
      } else {
        await firstValueFrom(this.api.post('/v1/admin/sms-templates', payload));
        this.success.set(`Created “${payload.name}”.`);
      }
      this.closeEditor();
      await this.loadTemplates();
    } catch (e) {
      this.dialogError.set(this.message(e, 'Could not save this SMS template.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggle(t: SmsTemplate, input: HTMLInputElement): Promise<void> {
    this.resetMessages();
    this.toggling.set(t.id);
    try {
      const saved = await firstValueFrom(
        this.api.put<SmsTemplate>(`/v1/admin/sms-templates/${t.id}`, {
          name: t.name,
          eventKey: t.eventKey,
          caseTypeId: t.caseTypeId,
          language: t.language,
          body: t.body,
          isActive: input.checked,
          rowVersion: t.rowVersion,
        }),
      );
      this.templates.update((list) => list.map((x) => (x.id === t.id ? saved : x)));
    } catch (e) {
      input.checked = t.isActive;
      this.error.set(this.message(e, 'Could not update this SMS template.'));
    } finally {
      this.toggling.set(null);
    }
  }

  async deleteTemplate(t: SmsTemplate): Promise<void> {
    this.resetMessages();
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${t.name}”?`,
      text: t.isActive ? 'Applicants stop receiving this SMS.' : undefined,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/sms-templates/${t.id}`)),
      errorMessage: (e) => this.message(e, 'Could not delete this SMS template.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${t.name}”.`);
    await this.loadTemplates();
  }

  async sendTest(): Promise<void> {
    this.testPhone.markAsTouched();
    this.form.controls.eventKey.markAsTouched();
    this.form.controls.body.markAsTouched();
    if (this.testPhone.invalid || this.form.controls.eventKey.invalid || this.form.controls.body.invalid) return;
    this.testing.set(true);
    this.testResult.set(null);
    this.dialogError.set(null);
    try {
      this.testResult.set(
        await firstValueFrom(
          this.api.post<SmsTestResult>('/v1/admin/sms-templates/test', {
            eventKey: this.form.controls.eventKey.value,
            language: this.form.controls.language.value,
            phoneNumber: normalizeEthiopianMobile(this.testPhone.value) ?? this.testPhone.value.trim(),
            body: this.form.controls.body.value.trim(),
          }),
        ),
      );
      if (this.messages()) void this.loadMessages();
    } catch (e) {
      this.dialogError.set(this.message(e, 'Could not send the test message.'));
    } finally {
      this.testing.set(false);
    }
  }

  render(text: string, language: Language): string {
    const values = this.overview()?.sampleValues[language] ?? {};
    return text
      .replace(/\{[^{}]*\}/g, (m) => values[m] ?? '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  // ---- Sent messages ----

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

  // ---- Loading ----

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    await this.loadTemplates();
    this.loading.set(false);
  }

  private async loadTemplates(): Promise<void> {
    try {
      const overview = await firstValueFrom(this.api.get<SmsOverview>('/v1/admin/sms-templates'));
      this.overview.set(overview);
      this.templates.set(overview.templates);
    } catch (e) {
      this.error.set(this.message(e, 'Could not load SMS templates.'));
    }
  }

  private openDialog(): void {
    this.testOpen.set(false);
    this.testResult.set(null);
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private resetMessages(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    this.dialogError.set(null);
  }

  private message(e: unknown, fallback: string): string {
    return e instanceof ApiError ? e.message : fallback;
  }
}
