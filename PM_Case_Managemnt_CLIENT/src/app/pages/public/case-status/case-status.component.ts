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
  template: `
    @if (publicAccess.currentCase(); as verifiedCase) {
      <section class="status-card card" aria-labelledby="case-title">
        <header class="case-head">
          <div class="case-title-block">
            <p class="eyebrow"><app-icon name="file-text" />Case status</p>
            <span class="case-no"><app-icon name="hash" />{{ verifiedCase.caseNumber }}</span>
            <h1 id="case-title">{{ verifiedCase.title }}</h1>
          </div>
          <span [class]="'status ' + pillClass(verifiedCase.status)">
            <app-icon [name]="statusIcon(verifiedCase.status)" />{{ currentStatusLabel() }}
          </span>
        </header>

        @if (loadError()) {
          <app-alert type="error">{{ loadError() }}</app-alert>
          <app-button variant="outline" type="button" (click)="loadTrack()" [loading]="loading()">
            <app-icon name="refresh" />
            <span>Refresh case progress</span>
          </app-button>
        } @else if (loading() && !publicAccess.currentTrack()) {
          <p class="loading-message" role="status">Loading case progress…</p>
        } @else if (publicAccess.currentTrack(); as track) {
          <div [class]="'status-banner tone-' + tone(track.status)">
            <span class="banner-icon" aria-hidden="true"><app-icon [name]="statusIcon(track.status)" /></span>
            <div>
              <strong>{{ track.statusLabel || label[track.status] }}</strong>
              <p>{{ helper(track.status) }}</p>
            </div>
          </div>

          <section class="progress-section" aria-labelledby="workflow-heading">
            <h2 id="workflow-heading">Case progress</h2>
            @if (track.stages.length) {
              <ol class="workflow-stages">
                @for (step of track.stages; track step.stageCode) {
                  <li [class]="stageClass(step.status)">
                    <span class="stage-dot"><app-icon [name]="stageIcon(step.status)" /></span>
                    <span class="stage-content">
                      <strong>{{ step.name }}</strong>
                      <small>{{ stageLabel(step.status) }}</small>
                      @if (step.completedAt) {
                        <time [attr.datetime]="step.completedAt">{{ step.completedAt | date: 'mediumDate' }}</time>
                      }
                    </span>
                  </li>
                }
              </ol>
            } @else {
              <p class="empty-note">Workflow stages have not been published for this service.</p>
            }
          </section>

          <section class="timeline-section" aria-labelledby="timeline-heading">
            <h2 id="timeline-heading">Updates</h2>
            @if (track.timeline.length) {
              <ol class="timeline" aria-label="Public case updates">
                @for (event of track.timeline; track $index) {
                  <li class="timeline-event">
                    <span class="event-dot" aria-hidden="true"></span>
                    <div class="event-content">
                      <strong>{{ event.message }}</strong>
                      <small>{{ event.eventType }}</small>
                      <time [attr.datetime]="event.occurredAt">{{ event.occurredAt | date: 'medium' }}</time>
                    </div>
                  </li>
                }
              </ol>
            } @else {
              <p class="empty-note">There are no public updates yet.</p>
            }
          </section>

          <dl class="facts">
            <div class="fact">
              <span class="fact-icon" aria-hidden="true"><app-icon name="activity" /></span>
              <div><dt>Status</dt><dd>{{ track.statusLabel || label[track.status] }}</dd></div>
            </div>
            <div class="fact">
              <span class="fact-icon" aria-hidden="true"><app-icon name="calendar" /></span>
              <div><dt>Submitted</dt><dd>{{ track.createdAt | date: 'mediumDate' }}</dd></div>
            </div>
            @if (track.dueAt) {
              <div class="fact">
                <span class="fact-icon" aria-hidden="true"><app-icon name="clock" /></span>
                <div><dt>Expected by</dt><dd>{{ track.dueAt | date: 'mediumDate' }}</dd></div>
              </div>
            }
          </dl>

          @if (track.activeRequests.length) {
            <section class="requests-section" aria-labelledby="requests-heading">
              <h2 id="requests-heading">Action needed</h2>
              @for (request of track.activeRequests; track request.requestId) {
                <article class="request-card">
                  <h3>{{ request.title }}</h3>
                  <p class="request-message">{{ request.message }}</p>
                  @if (request.expiresAt) {
                    <p class="request-deadline">Please respond by {{ request.expiresAt | date: 'mediumDate' }}.</p>
                  }
                  <form class="response-form" [formGroup]="responseForm(request)" (ngSubmit)="submitResponse(request)" novalidate>
                    @for (field of responseFields(request); track field.key) {
                      <div class="field">
                        @if (field.definition.enum?.length) {
                          <label class="field-label" [for]="'response-' + request.requestId + '-' + field.key">
                            {{ field.definition.title || field.key }}@if (field.required) { <span aria-hidden="true"> *</span> }
                          </label>
                          <select class="input" [id]="'response-' + request.requestId + '-' + field.key" [formControlName]="field.key">
                            <option [ngValue]="null">Select an option</option>
                            @for (option of field.definition.enum; track option) {
                              <option [value]="option">{{ option }}</option>
                            }
                          </select>
                        } @else if (field.definition.type === 'boolean') {
                          <label class="checkbox-field" [for]="'response-' + request.requestId + '-' + field.key">
                            <input [id]="'response-' + request.requestId + '-' + field.key" type="checkbox" [formControlName]="field.key" />
                            {{ field.definition.title || field.key }}
                          </label>
                        } @else {
                          <label class="field-label" [for]="'response-' + request.requestId + '-' + field.key">
                            {{ field.definition.title || field.key }}@if (field.required) { <span aria-hidden="true"> *</span> }
                          </label>
                          @if (field.definition.format === 'textarea') {
                            <textarea class="input" [id]="'response-' + request.requestId + '-' + field.key" [formControlName]="field.key" rows="3"></textarea>
                          } @else {
                            <input
                              class="input"
                              [id]="'response-' + request.requestId + '-' + field.key"
                              [type]="field.definition.format === 'date' ? 'date' : field.definition.type === 'number' || field.definition.type === 'integer' ? 'number' : 'text'"
                              [formControlName]="field.key"
                              [attr.min]="field.definition.minimum ?? null"
                              [attr.max]="field.definition.maximum ?? null"
                              [attr.maxlength]="field.definition.maxLength ?? null"
                            />
                          }
                        }
                        @if (requestFieldError(request, field.key, field.definition); as message) {
                          <small class="field-error" role="alert">{{ message }}</small>
                        }
                      </div>
                    }

                    @for (requirement of request.documentRequirements; track requirement.id) {
                      <div class="field document-field">
                        <label class="field-label" [for]="'response-file-' + request.requestId + '-' + requirement.id">
                          {{ requirement.name }}@if (requirement.required) { <span aria-hidden="true"> *</span> }
                        </label>
                        <input
                          class="input"
                          [id]="'response-file-' + request.requestId + '-' + requirement.id"
                          type="file"
                          [attr.accept]="acceptTypes(requirement)"
                          (change)="onResponseFileSelected(request, requirement, $event)"
                        />
                        @if (responseFiles()[request.requestId]?.[requirement.id]; as file) {
                          <small>{{ file.name }} · {{ formatFileSize(file.size) }}</small>
                        }
                        @if (responseUploading()[request.requestId]?.[requirement.id]) {
                          <small role="status">Uploading…</small>
                        }
                        @if (responseAttachmentIds()[request.requestId]?.[requirement.id]) {
                          <small class="upload-complete">Uploaded</small>
                        }
                        @if (responseUploadErrors()[request.requestId]?.[requirement.id]) {
                          <small class="field-error" role="alert">{{ responseUploadErrors()[request.requestId]?.[requirement.id] }}</small>
                        }
                        @if (attemptedResponses()[request.requestId] && requirement.required && !responseAttachmentIds()[request.requestId]?.[requirement.id]) {
                          <small class="field-error" role="alert">{{ requirement.name }} is required.</small>
                        }
                        <small>Allowed: {{ requirement.allowedContentTypes.join(', ') }} · Up to {{ formatFileSize(requirement.maxBytes) }}</small>
                      </div>
                    }

                    @if (responseErrors()[request.requestId]) {
                      <app-alert type="error">{{ responseErrors()[request.requestId] }}</app-alert>
                    }
                    @if (responseSuccess()[request.requestId]) {
                      <app-alert type="success">{{ responseSuccess()[request.requestId] }}</app-alert>
                    }
                    <app-button type="submit" [loading]="submittingResponses()[request.requestId] ?? false">
                      <app-icon name="send" />
                      <span>Send requested information</span>
                    </app-button>
                  </form>
                </article>
              }
            </section>
          }
        }

        <div class="case-actions">
          <p class="case-note">
            <app-icon name="info" />
            Your case details are private and visible only after verification.
          </p>
          <app-button variant="outline" type="button" (click)="done()">
            <app-icon name="arrow-left" />
            Track another case
          </app-button>
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; width: min(100%, 720px); animation: fade-up var(--t-slow) var(--ease-out) both; }
    .status-card { position: relative; overflow: hidden; padding: clamp(1.35rem, 3.2vw, 2.35rem); border-radius: var(--radius-xl); box-shadow: var(--shadow-md); }
    .status-card::before { position: absolute; inset: 0 0 auto; height: 4px; background: linear-gradient(90deg, var(--primary), #3f8cff 45%, var(--accent-bright)); content: ''; }
    .case-head, .status-banner { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
    .case-no { display: inline-flex; align-items: center; margin-top: 0.55rem; color: var(--muted); font-family: var(--font-mono); font-size: 0.78rem; }
    .case-head h1 { margin-top: 0.35rem; font-size: clamp(1.45rem, 3vw, 1.9rem); }
    .status-banner { justify-content: flex-start; margin-top: 1.35rem; padding: 0.95rem 1rem; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-muted); }
    .banner-icon, .stage-dot, .event-dot { display: grid; flex: 0 0 auto; place-items: center; border-radius: 50%; background: var(--primary-soft); color: var(--primary); }
    .banner-icon { width: 40px; height: 40px; font-size: 20px; }
    .status-banner p { margin: 0.15rem 0 0; color: var(--text-secondary); font-size: 0.84rem; line-height: 1.5; }
    .tone-warning { border-color: rgba(163, 90, 8, 0.2); background: var(--warning-soft); }
    .tone-success { border-color: rgba(13, 122, 83, 0.2); background: var(--success-soft); }
    .tone-danger { border-color: rgba(187, 45, 52, 0.2); background: var(--danger-soft); }
    .progress-section, .timeline-section, .requests-section { margin-top: 1.5rem; }
    .progress-section h2, .timeline-section h2, .requests-section h2 { margin: 0 0 0.8rem; font-size: 1rem; }
    .workflow-stages, .timeline { display: grid; gap: 0.7rem; margin: 0; padding: 0; list-style: none; }
    .workflow-stages { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .workflow-stages li { display: flex; gap: 0.65rem; padding: 0.8rem; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-soft); }
    .stage-dot, .event-dot { width: 30px; height: 30px; }
    .workflow-stages .completed .stage-dot { background: var(--success-soft); color: var(--success); }
    .workflow-stages .in-progress .stage-dot { background: var(--primary-soft); color: var(--primary); }
    .workflow-stages .failed .stage-dot { background: var(--danger-soft); color: var(--danger); }
    .stage-content, .event-content { display: grid; gap: 0.2rem; }
    .stage-content small, .stage-content time, .event-content small, .event-content time { color: var(--muted); font-size: 0.72rem; }
    .timeline-event { position: relative; display: flex; gap: 0.8rem; }
    .event-dot { width: 28px; height: 28px; border: 2px solid var(--primary-soft); }
    .empty-note, .loading-message { margin: 0; color: var(--muted); font-size: 0.85rem; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.7rem; margin: 1.6rem 0 0; }
    .fact { display: flex; align-items: center; gap: 0.65rem; padding: 0.75rem; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-soft); }
    .fact-icon { color: var(--primary); font-size: 17px; }
    .fact dt { color: var(--muted); font-size: 0.68rem; font-weight: 700; text-transform: uppercase; }
    .fact dd { margin: 0.1rem 0 0; font-size: 0.85rem; font-weight: 700; }
    .request-card { margin-top: 0.85rem; padding: 1rem; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-soft); }
    .request-card h3 { margin: 0; font-size: 0.98rem; }
    .request-message { margin: 0.35rem 0; color: var(--text-secondary); font-size: 0.84rem; line-height: 1.5; white-space: pre-line; }
    .request-deadline { margin: 0.5rem 0; color: var(--warning); font-size: 0.78rem; }
    .response-form { display: grid; gap: 0.8rem; margin-top: 0.8rem; }
    .checkbox-field { display: flex; align-items: center; gap: 0.55rem; min-height: 2.7rem; }
    .checkbox-field input { width: 1rem; height: 1rem; accent-color: var(--primary); }
    .upload-complete { color: var(--success); font-weight: 650; }
    .case-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.9rem; margin-top: 1.5rem; padding-top: 1.2rem; border-top: 1px solid var(--border); }
    .case-note { display: flex; align-items: flex-start; gap: 0.4rem; max-width: 30ch; margin: 0; color: var(--muted); font-size: 0.78rem; line-height: 1.5; }
    @media (max-width: 560px) { .case-head, .case-actions { flex-direction: column; align-items: stretch; } }
  `,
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
