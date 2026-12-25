import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, map, distinctUntilChanged } from 'rxjs';
import { ApiError } from '../../shared/models/api-response';
import { AuthService } from '../../auth/auth.service';
import { CaseStatusLabel, Permissions, SubcaseAction } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import {
  CaseAttachment,
  CaseDetail,
  CaseDocumentSlot,
  CaseSubcase,
  SubcaseStatusLabel,
  RequiredFileAccept,
  caseStatusTone,
  checkDocument,
  documentLimitBytes,
  formatBytes,
  formatMinutes,
  subcaseStatusTone,
} from './case.models';
import { SubcaseActionsService } from './subcase-actions.service';

@Component({
  selector: 'app-case-detail',
  standalone: false,
  templateUrl: './case-detail.component.html',
  styleUrl: './case-detail.component.css',
})
export class CaseDetailComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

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
  readonly record = signal<CaseDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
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

  async download(caseId: string, a: CaseAttachment): Promise<void> {
    this.downloading.set(a.id);
    try {
      const blob = await firstValueFrom(
        this.api.download(`/v1/cases/${encodeURIComponent(caseId)}/attachments/${encodeURIComponent(a.id)}`),
      );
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
