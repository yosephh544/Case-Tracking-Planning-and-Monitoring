import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, map, distinctUntilChanged } from 'rxjs';
import { ApiError } from '../../shared/models/api-response';
import { Examples, Limits } from '../../shared/limits';
import { ethiopianMobile, idNumber, normalizeEthiopianMobile, personName } from '../../shared/validators';
import { AuthService } from '../../auth/auth.service';
import { CaseSource, CaseStatusLabel, Language, LanguageLabel, Permissions, SubcaseAction, SubcaseStatus } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { ConfirmService } from '../../shared/services/confirm.service';
import {
  CaseAttachment,
  CaseDetail,
  CaseDocumentSlot,
  CaseSubcase,
  SubcaseAssignee,
  SubcaseStatusLabel,
  RequiredFileAccept,
  caseStatusTone,
  checkDocument,
  documentLimitBytes,
  formatBytes,
  formatMinutes,
  formatSpent,
  phaseTime,
  previewKind,
  subcaseStatusTone,
} from './case.models';
import { SubcaseActionsService } from './subcase-actions.service';
import { FileViewerComponent } from './file-viewer.component';

@Component({
  selector: 'app-case-detail',
  standalone: false,
  templateUrl: './case-detail.component.html',
  styleUrl: './case-detail.component.css',
})
export class CaseDetailComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = inject(ConfirmService);

  readonly statusLabel = CaseStatusLabel;
  readonly statusTone = caseStatusTone;
  readonly formatMinutes = formatMinutes;
  readonly formatBytes = formatBytes;
  readonly downloading = signal<string | null>(null);
  readonly uploading = signal<string | null>(null);
  readonly acting = signal<string | null>(null);
  readonly subcaseLabel = SubcaseStatusLabel;
  readonly actions = inject(SubcaseActionsService);
  readonly uploadErrors = signal<ReadonlyMap<string, string>>(new Map());
  readonly accept = RequiredFileAccept;

  private readonly auth = inject(AuthService);
  // Registrars and subcase handlers may add documents; the API enforces the same rule.
  readonly canUpload =
    this.auth.hasPermission(Permissions.CaseCreate) || this.auth.hasPermission(Permissions.CaseDecide);

  readonly uploadedCount = computed(() => this.record()?.documents.filter((d) => d.attachment).length ?? 0);
  // Files whose prerequisite is no longer configured for this case still stay downloadable.
  readonly otherAttachments = computed(() => {
    const c = this.record();
    if (!c) return [];
    const shown = new Set(c.documents.map((d) => d.attachment?.id).filter(Boolean));
    return c.attachments.filter((a) => !shown.has(a.id));
  });
  readonly phaseTime = phaseTime;
  readonly formatSpent = formatSpent;
  readonly record = signal<CaseDetail | null>(null);
  // Ticks so running phase timers move while the page is open.
  readonly now = signal(Date.now());

  // Active time across every phase so far, and the configured target for the phases that count.
  readonly totals = computed(() => {
    const now = this.now();
    const subs = this.record()?.subcases.filter((s) => s.status !== SubcaseStatus.Cancelled) ?? [];
    const spent = subs.reduce((sum, s) => sum + (phaseTime(s, now)?.minutes ?? 0), 0);
    const target = subs.reduce((sum, s) => sum + (s.slaMinutes ?? 0), 0);
    const started = subs.some((s) => s.startedAt);
    return { spent, target, started, running: subs.some((s) => phaseTime(s, now)?.running) };
  });

  // Approved stages out of those that count (cancelled ones never will).
  readonly progress = computed(() => {
    const subs = this.record()?.subcases.filter((s) => s.status !== SubcaseStatus.Cancelled) ?? [];
    const done = subs.filter((s) => s.status === SubcaseStatus.Approved).length;
    return { done, total: subs.length, percent: subs.length ? Math.round((done / subs.length) * 100) : 0 };
  });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private readonly viewer = viewChild.required(FileViewerComponent);
  readonly viewing = signal<string | null>(null);

  readonly limits = Limits;
  readonly examples = Examples;
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');
  readonly editError = signal<string | null>(null);
  readonly savingApplicant = signal(false);
  // External cases must keep an applicant; internal ones may clear all three fields.
  readonly applicantRequired = computed(() => this.record()?.source === CaseSource.External);
  readonly applicantForm = new FormGroup({
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.name), personName] }),
    nationalId: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.nationalId), idNumber] }),
    phoneNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(Limits.phoneNumber), ethiopianMobile],
    }),
    language: new FormControl<Language>(Language.Amharic, { nonNullable: true }),
  });
  readonly languages = [Language.Amharic, Language.English];

  // Reassign: '' is the unit queue (unassigned).
  private readonly assignDialog = viewChild<ElementRef<HTMLDialogElement>>('assignDialog');
  readonly assigning = signal<CaseSubcase | null>(null);
  readonly assignees = signal<SubcaseAssignee[] | null>(null);
  readonly assignChoice = signal<string>('');
  readonly assignError = signal<string | null>(null);
  readonly savingAssign = signal(false);
  readonly languageLabel = LanguageLabel;

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));

    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((id) => {
        if (id) void this.load(id);
      });
  }

  // Browsers show PDFs and images themselves; Word and Excel files can only be downloaded.
  canPreview(a: CaseAttachment): boolean {
    return previewKind(a.contentType) !== null;
  }

  async view(caseId: string, a: CaseAttachment): Promise<void> {
    this.viewing.set(a.id);
    this.error.set(null);
    try {
      this.viewer().show(await this.fetchFile(caseId, a), a.fileName);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not open the document.');
    } finally {
      this.viewing.set(null);
    }
  }

  private async fetchFile(caseId: string, a: CaseAttachment): Promise<Blob> {
    const blob = await firstValueFrom(
      this.api.download(`/v1/cases/${encodeURIComponent(caseId)}/attachments/${encodeURIComponent(a.id)}`),
    );
    // Retag with the stored type so the browser renders it instead of offering a download.
    return blob.type === a.contentType ? blob : new Blob([blob], { type: a.contentType });
  }

  async download(caseId: string, a: CaseAttachment): Promise<void> {
    this.downloading.set(a.id);
    try {
      const blob = await this.fetchFile(caseId, a);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = a.fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not download the document.');
    } finally {
      this.downloading.set(null);
    }
  }

  async upload(c: CaseDetail, slot: CaseDocumentSlot, input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkDocument(slot.fileType, file, documentLimitBytes(slot.maxSizeMb, c.maxFileBytes));
    this.setUploadError(slot.requiredFileId, problem);
    if (problem) return;

    const body = new FormData();
    body.append('requiredFileId', slot.requiredFileId);
    body.append('file', file, file.name);
    this.uploading.set(slot.requiredFileId);
    try {
      const saved = await firstValueFrom(
        this.api.post<CaseAttachment>(`/v1/cases/${encodeURIComponent(c.id)}/attachments`, body),
      );
      this.record.update((r) =>
        r && {
          ...r,
          attachments: [...r.attachments.filter((a) => a.requiredFileId !== slot.requiredFileId), saved],
          documents: r.documents.map((d) => (d.requiredFileId === slot.requiredFileId ? { ...d, attachment: saved } : d)),
        },
      );
    } catch (e) {
      this.setUploadError(slot.requiredFileId, e instanceof ApiError ? e.message : 'Could not upload the document.');
    } finally {
      this.uploading.set(null);
    }
  }

  private setUploadError(id: string, message: string | null): void {
    this.uploadErrors.update((m) => {
      const next = new Map(m);
      if (message) next.set(id, message);
      else next.delete(id);
      return next;
    });
  }

  readonly subcaseTone = subcaseStatusTone;

  async act(c: CaseDetail, s: CaseSubcase, action: SubcaseAction): Promise<void> {
    this.acting.set(s.id + action);
    this.error.set(null);
    try {
      const outcome = await this.actions.run(
        { caseId: c.id, caseNumber: c.caseNumber, subcaseId: s.id, subcaseName: s.name, rowVersion: s.rowVersion },
        action,
      );
      if (outcome.done) this.record.set(outcome.detail);
      else if (outcome.error) this.error.set(outcome.error);
    } finally {
      this.acting.set(null);
    }
  }

  async closeCase(c: CaseDetail): Promise<void> {
    await this.confirm.confirmAction({
      title: `Close ${c.caseNumber}?`,
      text: c.clientName ? 'The applicant gets the "Request completed" SMS.' : undefined,
      confirmText: 'Close case',
      tone: 'primary',
      action: async () =>
        this.record.set(
          await firstValueFrom(
            this.api.post<CaseDetail>(`/v1/cases/${encodeURIComponent(c.id)}/close`, { rowVersion: c.rowVersion }),
          ),
        ),
      errorMessage: (e) => (e instanceof ApiError ? e.message : 'Could not close the case.'),
    });
  }

  async openReassign(c: CaseDetail, s: CaseSubcase): Promise<void> {
    this.assigning.set(s);
    this.assignees.set(null);
    this.assignChoice.set(s.assignedUserId ?? '');
    this.assignError.set(null);
    const dialog = this.assignDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    try {
      this.assignees.set(
        await firstValueFrom(
          this.api.get<SubcaseAssignee[]>(`/v1/cases/${encodeURIComponent(c.id)}/subcases/${encodeURIComponent(s.id)}/assignees`),
        ),
      );
    } catch (e) {
      this.assignees.set([]);
      this.assignError.set(e instanceof ApiError ? e.message : 'Could not load the employees.');
    }
  }

  closeReassign(): void {
    this.assignDialog()?.nativeElement.close();
  }

  async saveReassign(): Promise<void> {
    const c = this.record();
    const s = this.assigning();
    if (!c || !s) return;
    this.savingAssign.set(true);
    this.assignError.set(null);
    try {
      const updated = await firstValueFrom(
        this.api.post<CaseDetail>(`/v1/cases/${encodeURIComponent(c.id)}/subcases/${encodeURIComponent(s.id)}/assign`, {
          userId: this.assignChoice() || null,
          rowVersion: s.rowVersion,
        }),
      );
      this.record.set(updated);
      this.closeReassign();
    } catch (e) {
      this.assignError.set(e instanceof ApiError ? e.message : 'Could not reassign this subcase.');
    } finally {
      this.savingAssign.set(false);
    }
  }

  openEditor(c: CaseDetail): void {
    this.applicantForm.reset({
      fullName: c.clientName ?? '',
      nationalId: c.clientNationalId ?? '',
      phoneNumber: c.clientPhoneNumber ?? '',
      language: c.clientLanguage ?? Language.Amharic,
    });
    this.editError.set(null);
    this.syncRequired();
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async saveApplicant(): Promise<void> {
    const c = this.record();
    if (!c) return;
    this.syncRequired();
    this.applicantForm.markAllAsTouched();
    if (this.applicantForm.invalid) return;

    const v = this.applicantForm.getRawValue();
    this.savingApplicant.set(true);
    this.editError.set(null);
    try {
      const updated = await firstValueFrom(
        this.api.put<CaseDetail>(`/v1/cases/${encodeURIComponent(c.id)}/applicant`, {
          fullName: v.fullName.trim(),
          nationalId: v.nationalId.trim(),
          phoneNumber: normalizeEthiopianMobile(v.phoneNumber) ?? v.phoneNumber.trim(),
          language: v.language,
          rowVersion: c.rowVersion,
        }),
      );
      this.record.set(updated);
      this.closeEditor();
    } catch (e) {
      this.editError.set(e instanceof ApiError ? e.message : 'Could not update the applicant.');
    } finally {
      this.savingApplicant.set(false);
    }
  }

  // All three are required for an external case, or once any one is filled on an internal case.
  private syncRequired(): void {
    const { fullName, nationalId, phoneNumber } = this.applicantForm.controls;
    const controls = [fullName, nationalId, phoneNumber];
    const needed = this.applicantRequired() || controls.some((x) => x.value.trim());
    for (const control of controls) {
      if (needed) control.addValidators(Validators.required);
      else control.removeValidators(Validators.required);
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.record.set(null);
    try {
      this.record.set(await firstValueFrom(this.api.get<CaseDetail>(`/v1/cases/${encodeURIComponent(id)}`)));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load case details.');
    } finally {
      this.loading.set(false);
    }
  }
}
