import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Examples, Limits } from '../../shared/limits';
import { ethiopianMobile, idNumber, normalizeEthiopianMobile, personName } from '../../shared/validators';
import { ApiError } from '../../shared/models/api-response';
import { RequiredFile } from '../../shared/models/admin.models';
import { CaseSource, ExecutionMode, Language, LanguageLabel, RequiredFileTypeOptions } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { groupAreasByParent } from '../../shared/utils/area-tree';
import {
  CaseIntakeCatalog,
  CreatedCase,
  IntakeSubcase,
  RequiredFileAccept,
  checkDocument,
  documentLimitBytes,
  formatBytes,
  formatMinutes,
  previewKind,
} from './case.models';

interface DocumentSlot {
  file: RequiredFile;
  // Must be attached now: a case-level document marked required. Stage documents may come later.
  required: boolean;
  limitBytes: number;
  stages: string[];
}


interface StageGroup {
  order: number;
  parallel: boolean;
  stages: IntakeSubcase[];
}

@Component({
  selector: 'app-case-new',
  standalone: false,
  templateUrl: './case-new.component.html',
  styleUrl: './case-new.component.css',
})
export class CaseNewComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly limits = Limits;
  readonly examples = Examples;
  readonly sources = [CaseSource.External, CaseSource.Internal];
  readonly formatMinutes = formatMinutes;
  readonly formatBytes = formatBytes;
  readonly accept = RequiredFileAccept;

  // Chosen file per required file id, and a per-slot message when a choice was refused.
  readonly attached = signal<ReadonlyMap<string, File>>(new Map());

  canPreview(file: File): boolean {
    return previewKind(file.type) !== null;
  }
  readonly fileErrors = signal<ReadonlyMap<string, string>>(new Map());
  readonly submitted = signal(false);

  readonly catalog = signal<CaseIntakeCatalog | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    caseTypeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    source: new FormControl<CaseSource>(CaseSource.External, { nonNullable: true }),
    nationalId: new FormControl('', { nonNullable: true }),
    fullName: new FormControl('', { nonNullable: true }),
    phoneNumber: new FormControl('', { nonNullable: true }),
    language: new FormControl<Language>(Language.Amharic, { nonNullable: true }),
    serviceAreaId: new FormControl('', { nonNullable: true }),
  });
  readonly languages = [Language.Amharic, Language.English];
  readonly languageLabel = LanguageLabel;
  readonly language = toSignal(this.form.controls.language.valueChanges, { initialValue: Language.Amharic });

  // Control state is not a signal; this makes templates re-check on every form event (zoneless app).
  private readonly formEvents = toSignal(this.form.events);
  readonly caseTypeError = computed(() => {
    this.formEvents();
    const c = this.form.controls.caseTypeId;
    return c.invalid && (c.touched || c.dirty);
  });

  readonly locationError = computed(() => {
    this.formEvents();
    const c = this.form.controls.serviceAreaId;
    return c.invalid && (c.touched || c.dirty);
  });

  // Branch-based handling needs the applicant's area, even for internal requests.
  readonly locationRequired = computed(() =>
    !!this.selected()?.requiresLocation || (this.source() === CaseSource.External && this.locations().length > 0),
  );

  private readonly caseTypeId = toSignal(this.form.controls.caseTypeId.valueChanges, { initialValue: '' });
  readonly source = toSignal(this.form.controls.source.valueChanges, { initialValue: CaseSource.External });
  private readonly serviceAreaId = toSignal(this.form.controls.serviceAreaId.valueChanges, { initialValue: '' });

  // The applicant's location picks the branch that works the case.
  readonly locations = computed(() => this.catalog()?.locations ?? []);
  // Locations listed under their parent area.
  readonly locationGroups = computed(() => groupAreasByParent(this.locations()));
  readonly selectedLocation = computed(() => this.locations().find((l) => l.id === this.serviceAreaId()) ?? null);

  readonly selected = computed(() => this.catalog()?.items.find((t) => t.id === this.caseTypeId()) ?? null);

  // Stages sharing an order run together; the first group opens as soon as the case is registered.
  readonly stageGroups = computed<StageGroup[]>(() => {
    const type = this.selected();
    if (!type) return [];
    if (!type.hasSubcases) {
      return [
        {
          order: 1,
          parallel: false,
          stages: [
            {
              name: type.name,
              order: 1,
              executionMode: ExecutionMode.Sequential,
              orgUnitType: type.orgUnitType!,
              slaMinutes: type.totalSlaMinutes || null,
              feeAmount: null,
              requiredFiles: [],
            },
          ],
        },
      ];
    }
    const groups = new Map<number, IntakeSubcase[]>();
    for (const s of type.subcases) groups.set(s.order, [...(groups.get(s.order) ?? []), s]);
    return [...groups.entries()]
      .sort(([a], [b]) => a - b)
      .map(([order, stages]) => ({
        order,
        parallel: stages.some((s) => s.executionMode === ExecutionMode.Parallel) && stages.length > 1,
        stages,
      }));
  });

  // Case-level prerequisites first, then documents a later stage needs, without repeats.
  readonly documents = computed<DocumentSlot[]>(() => {
    const type = this.selected();
    if (!type) return [];
    const slots = new Map<string, DocumentSlot>();
    const limit = (f: RequiredFile) => documentLimitBytes(f.maxSizeMb, type.maxFileBytes);
    for (const f of type.requiredFiles) slots.set(f.id, { file: f, required: f.isRequired, limitBytes: limit(f), stages: [] });
    for (const s of type.subcases) {
      for (const f of s.requiredFiles) {
        const slot = slots.get(f.id) ?? { file: f, required: false, limitBytes: limit(f), stages: [] };
        slot.stages.push(s.name);
        slots.set(f.id, slot);
      }
    }
    return [...slots.values()].sort(
      (a, b) => Number(b.required) - Number(a.required) || a.file.name.localeCompare(b.file.name),
    );
  });

  readonly missingRequired = computed(() =>
    this.documents().filter((d) => d.required && !this.attached().has(d.file.id)),
  );

  readonly attachedCount = computed(() => this.documents().filter((d) => this.attached().has(d.file.id)).length);

  readonly totalFee = computed(() =>
    (this.selected()?.subcases ?? []).reduce((sum, s) => sum + (s.feeAmount ?? 0), 0),
  );

  // A case type that cannot be routed yet is listed but not selectable.
  readonly blockedReason = computed(() => {
    const type = this.selected();
    if (!type) return null;
    if (type.hasSubcases && type.subcases.length === 0) return `${type.name} has no active subcases configured yet.`;
    if (!type.hasSubcases && !type.orgUnitType) return `${type.name} has no handling unit configured yet.`;
    if (!type.nextCaseNumber) return 'No active budget year is configured, so no case number can be issued.';
    if (type.requiresLocation && this.locations().length === 0)
      return `${type.name} is handled by a branch, but no service areas are configured yet.`;
    return null;
  });

  constructor() {
    // Documents belong to one case type; switching type starts over.
    effect(() => {
      this.caseTypeId();
      this.attached.set(new Map());
      this.fileErrors.set(new Map());
      this.submitted.set(false);
    });
    // External cases need the applicant; applying it right away shows the * before submit.
    effect(() => {
      const external = this.source() === CaseSource.External;
      const { nationalId, fullName, phoneNumber } = this.form.controls;
      for (const c of [nationalId, fullName, phoneNumber]) {
        c.setValidators(external ? [Validators.required, ...this.baseValidators(c)] : this.baseValidators(c));
        c.updateValueAndValidity({ emitEvent: false });
      }
    });
    // Once a case type can land in a branch, its area decides who works it.
    effect(() => {
      const location = this.form.controls.serviceAreaId;
      location.setValidators(this.locationRequired() ? [Validators.required] : []);
      location.updateValueAndValidity({ emitEvent: false });
    });
  }

  cancel(): void {
    void this.router.navigate(['/office/cases']);
  }

  ngOnInit(): void {
    void this.load();
  }

  pickFile(slot: DocumentSlot, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = checkDocument(slot.file.fileType, file, slot.limitBytes);
    this.fileErrors.update((m) => withEntry(m, slot.file.id, problem));
    if (!problem) this.attached.update((m) => withEntry(m, slot.file.id, file));
  }

  removeFile(id: string): void {
    this.attached.update((m) => withEntry(m, id, null));
    this.fileErrors.update((m) => withEntry(m, id, null));
  }


  fileTypeLabel(type: string): string {
    return RequiredFileTypeOptions.find((o) => o.value === type)?.label ?? type;
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.catalog.set(await firstValueFrom(this.api.get<CaseIntakeCatalog>('/v1/cases/intake')));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load case types.');
    } finally {
      this.loading.set(false);
    }
  }

  async submit(): Promise<void> {
    const external = this.source() === CaseSource.External;
    // An internal request may skip the applicant, but a partly filled applicant must be completed.
    const { nationalId, fullName, phoneNumber } = this.form.controls;
    const applicantControls = [nationalId, fullName, phoneNumber];
    const partial = applicantControls.some((c) => c.value.trim());
    for (const c of applicantControls) {
      c.setValidators(external || partial ? [Validators.required, ...this.baseValidators(c)] : this.baseValidators(c));
      c.updateValueAndValidity();
    }
    this.form.markAllAsTouched();
    this.submitted.set(true);
    if (this.form.invalid || this.missingRequired().length || this.blockedReason() || this.saving()) return;

    const v = this.form.getRawValue();
    const body = new FormData();
    body.append('caseTypeId', v.caseTypeId);
    body.append('source', v.source);
    body.append('nationalId', v.nationalId.trim());
    body.append('fullName', v.fullName.trim());
    body.append('phoneNumber', normalizeEthiopianMobile(v.phoneNumber) ?? v.phoneNumber.trim());
    body.append('language', v.language);
    if (v.serviceAreaId) body.append('serviceAreaId', v.serviceAreaId);
    // The API matches each file to its prerequisite by the form field name.
    for (const [id, file] of this.attached()) body.append(id, file, file.name);

    this.saving.set(true);
    this.error.set(null);
    try {
      const created = await firstValueFrom(this.api.post<CreatedCase>('/v1/cases', body));
      await this.router.navigate(['/office/cases', created.id]);
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not register the case.');
      // The preview number may have been taken by someone else meanwhile.
      void this.load();
    } finally {
      this.saving.set(false);
    }
  }

  private baseValidators(control: FormControl<string>) {
    if (control === this.form.controls.nationalId) return [Validators.maxLength(Limits.nationalId), idNumber];
    if (control === this.form.controls.fullName) return [Validators.maxLength(Limits.name), personName];
    return [Validators.maxLength(Limits.phoneNumber), ethiopianMobile];
  }
}

function withEntry<T>(map: ReadonlyMap<string, T>, key: string, value: T | null): ReadonlyMap<string, T> {
  const next = new Map(map);
  if (value === null) next.delete(key);
  else next.set(key, value);
  return next;
}
