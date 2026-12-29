import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { ApiError } from '../../../shared/models/api-response';
import { CaseStatus, CaseStatusLabel, SubcaseStatus } from '../../../shared/models/enums';
import { PublicDocumentRequirement, PublicFormFieldSchema, PublicUpdateRequest } from '../../../shared/models/public-case.models';

@Component({
  selector: 'app-case-status',
  standalone: false,
  templateUrl: './case-status.component.html',
  styleUrl: './case-status.component.css',
})
export class CaseStatusComponent implements OnInit {
  readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);
  readonly label = CaseStatusLabel;
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly responseErrors = signal<Record<string, string>>({});
  readonly responseSuccess = signal<Record<string, string>>({});
  readonly responseIdempotencyKeys = signal<Record<string, string>>({});
  readonly submittingResponses = signal<Record<string, boolean>>({});
  readonly attemptedResponses = signal<Record<string, boolean>>({});
  readonly responseFiles = signal<Record<string, Record<string, File | null>>>({});
  readonly responseAttachmentIds = signal<Record<string, Record<string, string>>>({});
  readonly responseUploadErrors = signal<Record<string, Record<string, string>>>({});
  readonly responseUploading = signal<Record<string, Record<string, boolean>>>({});
  readonly currentStatusLabel = computed(() => {
    const track = this.publicAccess.currentTrack();
    return track?.statusLabel || this.label[track?.status ?? CaseStatus.Submitted];
  });
  readonly responseForms = new Map<string, FormRecord<FormControl<unknown>>>();

  ngOnInit(): void {
    void this.loadTrack();
  }

  async loadTrack(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      await this.publicAccess.refreshTrack();
    } catch (e) {
      this.loadError.set(e instanceof ApiError ? e.message : 'Case progress could not be loaded. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }

  responseForm(request: PublicUpdateRequest): FormRecord<FormControl<unknown>> {
    const existing = this.responseForms.get(request.requestId);
    if (existing) return existing;
    const required = new Set(request.fieldsSchema.required ?? []);
    const controls = Object.create(null) as Record<string, FormControl<unknown>>;
    for (const [key, definition] of Object.entries(request.fieldsSchema.properties ?? {})) {
      const validators = required.has(key) && definition.type !== 'boolean' ? [Validators.required] : [];
      if (definition.type === 'integer') validators.push(Validators.pattern(/^-?\d+$/));
      if (definition.minLength !== undefined) validators.push(Validators.minLength(definition.minLength));
      if (definition.maxLength !== undefined) validators.push(Validators.maxLength(definition.maxLength));
      if (definition.minimum !== undefined) validators.push(Validators.min(definition.minimum));
      if (definition.maximum !== undefined) validators.push(Validators.max(definition.maximum));
      const defaultValue = definition.default ?? (definition.type === 'boolean' ? false : null);
      controls[key] = new FormControl<unknown>(defaultValue, { validators });
    }
    const form = new FormRecord<FormControl<unknown>>(controls);
    this.responseForms.set(request.requestId, form);
    return form;
  }

  responseFields(request: PublicUpdateRequest): Array<{ key: string; definition: PublicFormFieldSchema; required: boolean }> {
    const required = new Set(request.fieldsSchema.required ?? []);
    return Object.entries(request.fieldsSchema.properties ?? {}).map(([key, definition]) => ({
      key,
      definition,
      required: required.has(key),
    }));
  }

  requestFieldError(request: PublicUpdateRequest, key: string, definition: PublicFormFieldSchema): string | null {
    if (!this.attemptedResponses()[request.requestId]) return null;
    const errors = this.responseForm(request).controls[key]?.errors;
    if (!errors) return null;
    if (errors['required']) return `${definition.title || key} is required.`;
    if (errors['minlength']) return `${definition.title || key} is too short.`;
    if (errors['maxlength']) return `${definition.title || key} is too long.`;
    if (errors['min'] || errors['max']) return `${definition.title || key} is outside the allowed range.`;
    return `${definition.title || key} is invalid.`;
  }

  async onResponseFileSelected(
    request: PublicUpdateRequest,
    requirement: PublicDocumentRequirement,
    event: Event,
  ): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const track = this.publicAccess.currentTrack();
    if (!file || !track) return;

    this.responseFiles.update((files) => ({
      ...files,
      [request.requestId]: { ...files[request.requestId], [requirement.id]: file },
    }));
    this.responseAttachmentIds.update((ids) => {
      const next = { ...ids, [request.requestId]: { ...ids[request.requestId] } };
      delete next[request.requestId][requirement.id];
      return next;
    });
    this.responseUploadErrors.update((errors) => ({
      ...errors,
      [request.requestId]: { ...errors[request.requestId], [requirement.id]: '' },
    }));
    this.responseUploading.update((state) => ({
      ...state,
      [request.requestId]: { ...state[request.requestId], [requirement.id]: true },
    }));
    try {
      if (file.size > requirement.maxBytes || !requirement.allowedContentTypes.includes(file.type)) {
        throw new ApiError(`${requirement.name}: choose an allowed file type within the size limit.`, 400);
      }
      const attachmentId = await this.publicAccess.uploadResponseFile(track, request, requirement.id, file);
      if (this.responseFiles()[request.requestId]?.[requirement.id] !== file) return;
      this.responseAttachmentIds.update((ids) => ({
        ...ids,
        [request.requestId]: { ...ids[request.requestId], [requirement.id]: attachmentId },
      }));
    } catch (e) {
      if (this.responseFiles()[request.requestId]?.[requirement.id] === file) {
        this.responseUploadErrors.update((errors) => ({
          ...errors,
          [request.requestId]: {
            ...errors[request.requestId],
            [requirement.id]: e instanceof ApiError ? e.message : 'The file could not be uploaded. Please try again.',
          },
        }));
      }
    } finally {
      if (this.responseFiles()[request.requestId]?.[requirement.id] === file) {
        this.responseUploading.update((state) => ({
          ...state,
          [request.requestId]: { ...state[request.requestId], [requirement.id]: false },
        }));
      }
    }
  }

  async submitResponse(request: PublicUpdateRequest): Promise<void> {
    const track = this.publicAccess.currentTrack();
    if (!track || this.submittingResponses()[request.requestId]) return;
    const form = this.responseForm(request);
    form.markAllAsTouched();
    this.attemptedResponses.update((attempted) => ({ ...attempted, [request.requestId]: true }));
    if (Object.values(this.responseUploading()[request.requestId] ?? {}).some(Boolean)) {
      this.responseErrors.update((errors) => ({
        ...errors,
        [request.requestId]: 'Wait for document uploads to finish before submitting.',
      }));
      return;
    }
    const missing = request.documentRequirements.find(
      (requirement) => requirement.required && !this.responseAttachmentIds()[request.requestId]?.[requirement.id],
    );
    if (form.invalid || missing) {
      if (missing) {
        this.responseErrors.update((errors) => ({ ...errors, [request.requestId]: `${missing.name} is required.` }));
      } else {
        this.responseErrors.update((errors) => ({ ...errors, [request.requestId]: '' }));
      }
      return;
    }

    this.submittingResponses.update((state) => ({ ...state, [request.requestId]: true }));
    this.responseErrors.update((errors) => ({ ...errors, [request.requestId]: '' }));
    this.responseSuccess.update((messages) => ({ ...messages, [request.requestId]: '' }));
    const idempotencyKey = this.responseIdempotencyKeys()[request.requestId] ?? crypto.randomUUID();
    this.responseIdempotencyKeys.update((keys) => ({ ...keys, [request.requestId]: idempotencyKey }));
    try {
      await this.publicAccess.respond(track.caseNumber, {
        requestId: request.requestId,
        fields: Object.fromEntries(
          this.responseFields(request).map(({ key }) => [key, form.controls[key]?.value]),
        ),
        attachmentIds: Object.values(this.responseAttachmentIds()[request.requestId] ?? {}),
      }, idempotencyKey);
      this.responseSuccess.update((messages) => ({ ...messages, [request.requestId]: 'Information submitted.' }));
      const refreshed = await this.publicAccess.refreshTrack();
      if (!refreshed.activeRequests.some((active) => active.requestId === request.requestId)) {
        this.responseIdempotencyKeys.update((keys) => {
          const next = { ...keys };
          delete next[request.requestId];
          return next;
        });
      }
    } catch (e) {
      this.responseErrors.update((errors) => ({
        ...errors,
        [request.requestId]: e instanceof ApiError ? e.message : 'Your response could not be submitted. Please try again.',
      }));
    } finally {
      this.submittingResponses.update((state) => ({ ...state, [request.requestId]: false }));
    }
  }

  acceptTypes(requirement: PublicDocumentRequirement): string {
    return requirement.allowedContentTypes.join(',');
  }

  formatFileSize(size: number): string {
    return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  done(): void {
    this.publicAccess.clear();
    void this.router.navigate(['/track']);
  }

  tone(s: CaseStatus): 'info' | 'warning' | 'success' | 'danger' | 'neutral' {
    switch (s) {
      case CaseStatus.PendingClient:
        return 'warning';
      case CaseStatus.Approved:
      case CaseStatus.Completed:
        return 'success';
      case CaseStatus.Rejected:
        return 'danger';
      case CaseStatus.Closed:
        return 'neutral';
      default:
        return 'info';
    }
  }

  pillClass(s: CaseStatus): string {
    const tone = this.tone(s);
    return tone === 'neutral' ? 'status-inactive' : `badge-${tone}`;
  }

  statusIcon(s: CaseStatus): IconName {
    switch (s) {
      case CaseStatus.Submitted:
        return 'clock';
      case CaseStatus.InProgress:
        return 'refresh';
      case CaseStatus.PendingClient:
        return 'alert-circle';
      case CaseStatus.Approved:
      case CaseStatus.Completed:
        return 'check-circle';
      case CaseStatus.Rejected:
        return 'ban';
      default:
        return 'shield-check';
    }
  }

  stageClass(s: SubcaseStatus): string {
    if (s === SubcaseStatus.Approved) return 'completed';
    if ([SubcaseStatus.Rejected, SubcaseStatus.Returned].includes(s)) return 'failed';
    if (s === SubcaseStatus.InProgress || s === SubcaseStatus.Open) return 'in-progress';
    return 'upcoming';
  }

  stageIcon(s: SubcaseStatus): IconName {
    if (s === SubcaseStatus.Approved) return 'check';
    if (s === SubcaseStatus.Rejected) return 'ban';
    if (s === SubcaseStatus.Returned) return 'arrow-left';
    if (s === SubcaseStatus.InProgress || s === SubcaseStatus.Open) return 'refresh';
    return 'clock';
  }

  stageLabel(s: SubcaseStatus): string {
    return s.replace(/([a-z])([A-Z])/g, '$1 $2');
  }

  helper(s: CaseStatus): string {
    switch (s) {
      case CaseStatus.Submitted:
        return 'Your request has been received and is waiting to be reviewed.';
      case CaseStatus.InProgress:
        return 'Your request is being reviewed.';
      case CaseStatus.PendingClient:
        return 'Please complete the information requests below so your case can proceed.';
      case CaseStatus.Approved:
        return 'Your request has been approved.';
      case CaseStatus.Rejected:
        return 'This request was not approved. Review the updates for more details.';
      case CaseStatus.Completed:
        return 'Your request has been completed.';
      default:
        return 'This case is closed.';
    }
  }
}
