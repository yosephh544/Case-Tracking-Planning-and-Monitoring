import { Component, computed, DestroyRef, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, FormRecord, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PublicAccessService } from '../../../auth/public-access.service';
import { Examples, Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { PublicCaseCreated, PublicDocumentRequirement, PublicFormFieldSchema, PublicService } from '../../../shared/models/public-case.models';

@Component({
  selector: 'app-track',
  standalone: false,
  templateUrl: './track.component.html',
  styleUrl: './track.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class TrackComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);

  readonly form = inject(FormBuilder).nonNullable.group({
    caseNumber: [
      '',
      [Validators.required, Validators.maxLength(Limits.caseNumber), Validators.pattern(Patterns.caseNumber)],
    ],
    phoneNumber: [
      '',
      [Validators.required, Validators.maxLength(Limits.phoneNumber), Validators.pattern(Patterns.phoneNumber)],
    ],
  });
  readonly limits = Limits;
  readonly examples = Examples;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeTab = signal<'track' | 'request'>('track');
  readonly services = signal<PublicService[]>([]);
  readonly servicesLoading = signal(false);
  readonly selectedService = signal<PublicService | null>(null);
  readonly serviceError = signal<string | null>(null);
  readonly intakeError = signal<string | null>(null);
  readonly intakeSuccess = signal<PublicCaseCreated | null>(null);
  readonly intakeLoading = signal(false);
  readonly fieldFiles = signal<Record<string, File | null>>({});
  readonly attachmentIds = signal<Record<string, string>>({});
  readonly uploadErrors = signal<Record<string, string>>({});
  readonly uploading = signal<Record<string, boolean>>({});
  private idempotencyKey: string | null = null;
  readonly intakeForm = new FormGroup({
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    nationalId: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(Patterns.nationalId), Validators.maxLength(Limits.nationalId)],
    }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    serviceAreaId: new FormControl('', { nonNullable: true }),
    fields: new FormRecord<FormControl<unknown>>(Object.create(null)),
  });
  readonly formFields = computed(() => {
    const schema = this.selectedService()?.formSchema;
    return Object.entries(schema?.properties ?? {}).map(([key, definition]) => ({
      key,
      definition,
      required: schema?.required?.includes(key) ?? false,
    }));
  });

  ngOnInit(): void {
    void this.loadServices();
    this.intakeForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.idempotencyKey = null;
    });
  }

  async loadServices(): Promise<void> {
    this.servicesLoading.set(true);
    this.serviceError.set(null);
    try {
      this.services.set(await this.publicAccess.getServices());
    } catch (e) {
      this.serviceError.set(e instanceof ApiError ? e.message : 'Services could not be loaded. Please try again.');
    } finally {
      this.servicesLoading.set(false);
    }
  }

  selectService(service: PublicService): void {
    this.selectedService.set(service);
    this.intakeForm.reset();
    this.intakeForm.controls.serviceAreaId.setValidators(service.requiresLocation ? [Validators.required] : null);
    this.intakeForm.controls.serviceAreaId.updateValueAndValidity();
    for (const key of Object.keys(this.intakeForm.controls.fields.controls)) {
      this.intakeForm.controls.fields.removeControl(key);
    }
    for (const field of this.formFields()) {
      const validators = field.required && field.definition.type !== 'boolean' ? [Validators.required] : [];
      if (field.definition.type === 'integer') validators.push(Validators.pattern(/^-?\d+$/));
      if (field.definition.minLength !== undefined) validators.push(Validators.minLength(field.definition.minLength));
      if (field.definition.maxLength !== undefined) validators.push(Validators.maxLength(field.definition.maxLength));
      if (field.definition.minimum !== undefined) validators.push(Validators.min(field.definition.minimum));
      if (field.definition.maximum !== undefined) validators.push(Validators.max(field.definition.maximum));
      const defaultValue = field.definition.default ?? (field.definition.type === 'boolean' ? false : null);
      this.intakeForm.controls.fields.addControl(field.key, new FormControl<unknown>(defaultValue, { validators }));
    }
    this.fieldFiles.set({});
    this.attachmentIds.set({});
    this.uploadErrors.set({});
    this.uploading.set({});
    this.intakeError.set(null);
    this.intakeSuccess.set(null);
    this.idempotencyKey = null;
  }

  async onFileSelected(requirement: PublicDocumentRequirement, event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) return;
    const service = this.selectedService();
    if (!service) return;

    this.fieldFiles.update((files) => ({ ...files, [requirement.id]: file }));
    this.attachmentIds.update((ids) => {
      const next = { ...ids };
      delete next[requirement.id];
      return next;
    });
    this.uploadErrors.update((errors) => ({ ...errors, [requirement.id]: '' }));
    this.uploading.update((state) => ({ ...state, [requirement.id]: true }));
    this.idempotencyKey = null;
    try {
      if (file.size > requirement.maxBytes || !requirement.allowedContentTypes.includes(file.type)) {
        throw new ApiError(`${requirement.name}: choose an allowed file type within the size limit.`, 400);
      }
      const attachmentId = await this.publicAccess.uploadIntakeFile(service, requirement.id, file);
      if (this.fieldFiles()[requirement.id] !== file || this.selectedService() !== service) return;
      this.attachmentIds.update((ids) => ({ ...ids, [requirement.id]: attachmentId }));
      this.uploadErrors.update((errors) => ({ ...errors, [requirement.id]: '' }));
    } catch (e) {
      if (this.fieldFiles()[requirement.id] === file && this.selectedService() === service) {
        this.uploadErrors.update((errors) => ({
          ...errors,
          [requirement.id]: e instanceof ApiError ? e.message : 'The file could not be uploaded. Please try again.',
        }));
      }
    } finally {
      if (this.fieldFiles()[requirement.id] === file && this.selectedService() === service) {
        this.uploading.update((state) => ({ ...state, [requirement.id]: false }));
      }
    }
  }

  fieldError(key: string, definition: PublicFormFieldSchema): string | null {
    const control = this.intakeForm.controls.fields.controls[key];
    if (!control?.touched || !control.errors) return null;
    if (control.errors['required']) return `${definition.title || key} is required.`;
    if (control.errors['minlength']) return `${definition.title || key} is too short.`;
    if (control.errors['maxlength']) return `${definition.title || key} is too long.`;
    if (control.errors['min'] || control.errors['max']) return `${definition.title || key} is outside the allowed range.`;
    return `${definition.title || key} is invalid.`;
  }

  async submitIntake(): Promise<void> {
    const service = this.selectedService();
    if (!service || this.intakeLoading()) return;
    this.intakeForm.markAllAsTouched();
    if (this.intakeForm.invalid) return;
    if (Object.values(this.uploading()).some(Boolean)) {
      this.intakeError.set('Wait for document uploads to finish before submitting.');
      return;
    }

    const missingDocument = service.documentRequirements.find(
      (requirement) => requirement.required && !this.attachmentIds()[requirement.id],
    );
    if (missingDocument) {
      this.intakeError.set(`${missingDocument.name} must be uploaded before submitting.`);
      return;
    }

    this.intakeLoading.set(true);
    this.intakeError.set(null);
    this.intakeSuccess.set(null);
    this.idempotencyKey ??= crypto.randomUUID();
    try {
      const { fullName, nationalId, phoneNumber } = this.intakeForm.controls;
      const fields = Object.fromEntries(
        this.formFields().map(({ key }) => [key, this.intakeForm.controls.fields.controls[key]?.value]),
      );
      const result = await this.publicAccess.createCase(
        {
          tenantCode: service.tenantCode,
          serviceCode: service.serviceCode,
          serviceVersion: service.version,
          nationalId: nationalId.value.trim().toUpperCase(),
          fullName: fullName.value.trim(),
          phoneNumber: phoneNumber.value.trim(),
          serviceAreaId: this.intakeForm.controls.serviceAreaId.value || null,
          fields,
          attachmentIds: Object.values(this.attachmentIds()),
        },
        this.idempotencyKey,
      );
      this.intakeSuccess.set(result);
      this.idempotencyKey = null;
    } catch (e) {
      this.intakeError.set(e instanceof ApiError ? e.message : 'Your request could not be submitted. Please try again.');
    } finally {
      this.intakeLoading.set(false);
    }
  }

  trackSubmittedCase(): void {
    const result = this.intakeSuccess();
    if (!result) return;
    this.form.controls.caseNumber.setValue(result.caseNumber);
    this.form.controls.phoneNumber.setValue(this.intakeForm.controls.phoneNumber.value);
    this.activeTab.set('track');
    this.intakeSuccess.set(null);
  }

  acceptTypes(requirement: PublicDocumentRequirement): string {
    return requirement.allowedContentTypes.join(',');
  }

  formatFileSize(size: number): string {
    return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  feeSummary(fee: unknown): string {
    if (typeof fee === 'string' || typeof fee === 'number') return String(fee);
    if (!fee || typeof fee !== 'object' || Array.isArray(fee)) return 'Fee details are configured.';
    const entries = Object.entries(fee).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value));
    if (!entries.length) return 'Fee details are configured.';
    return entries.map(([key, value]) => `${key.replace(/([a-z])([A-Z])/g, '$1 $2')}: ${value}`).join(' · ');
  }

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;

    this.loading.set(true);
    this.error.set(null);
    try {
      const { caseNumber, phoneNumber } = this.form.getRawValue();
      await this.publicAccess.verify(caseNumber, phoneNumber);
      await this.router.navigate(['/track/status']);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      this.loading.set(false);
    }
  }
}
