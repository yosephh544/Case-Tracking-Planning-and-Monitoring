import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import {
  CaseType,
  CaseTypeCatalog,
  RequiredFile,
  SubcaseDefinition,
  SubcaseRoleOption,
  UnitOption,
} from '../../../shared/models/admin.models';
import { ExecutionMode, OrgUnitType, OrgUnitTypeOptions, RequiredFileType, RequiredFileTypeOptions } from '../../../shared/models/enums';
import { MultiSelectOption } from '../../../shared/components/multi-select/multi-select.component';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { groupUnitsByParent } from '../../../shared/utils/org-tree';

type DurationUnit = 'Minutes' | 'Hours' | 'Days';

@Component({
  selector: 'app-case-types',
  standalone: false,
  templateUrl: './case-types.component.html',
  styleUrl: './case-types.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class CaseTypesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');
  private readonly subcaseDialog = viewChild<ElementRef<HTMLDialogElement>>('subcaseDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly executionModes: readonly ExecutionMode[] = [ExecutionMode.Sequential, ExecutionMode.Parallel];
  readonly durationUnits: readonly DurationUnit[] = ['Minutes', 'Hours', 'Days'];
  readonly skeletonRows = [1, 2, 3];

  readonly items = signal<CaseType[]>([]);
  readonly roleOptions = signal<SubcaseRoleOption[]>([]);
  // Org units a case type or stage can be pinned to; each Unit select lists those of its unit type.
  readonly unitOptions = signal<UnitOption[]>([]);
  readonly selectedCaseUnitType = signal<OrgUnitType | ''>('');
  readonly activeYearName = signal<string | null>(null);
  readonly activeYearToken = signal<string | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<CaseType | null>(null);
  // Customer obligations are added one at a time from a single text field.
  readonly obligations = signal<string[]>([]);
  readonly obligationInput = new FormControl('', { nonNullable: true });

  // Subcase modal state
  readonly activeCaseType = signal<CaseType | null>(null);
  readonly subcases = signal<SubcaseDefinition[]>([]);
  readonly loadingSubs = signal(false);
  readonly savingSub = signal(false);
  readonly subError = signal<string | null>(null);
  readonly subFormOpen = signal(false);
  readonly editingSub = signal<SubcaseDefinition | null>(null);
  readonly selectedSubUnitType = signal<OrgUnitType | ''>('');

  readonly compatibleRoles = computed(() => {
    const unitType = this.selectedSubUnitType();
    return unitType ? this.roleOptions().filter((r) => r.orgUnitType === unitType) : [];
  });

  // Units of the chosen type, listed under their parent unit.
  readonly subUnitGroups = computed(() => groupUnitsByParent(this.unitsOfType(this.selectedSubUnitType())));
  readonly caseUnitGroups = computed(() => groupUnitsByParent(this.unitsOfType(this.selectedCaseUnitType())));

  readonly activeTotalSla = computed(() => {
    const byOrder = new Map<number, { seq: number; par: number }>();
    for (const s of this.subcases()) {
      if (!s.isActive) continue;
      const entry = byOrder.get(s.order) ?? { seq: 0, par: 0 };
      const mins = s.slaMinutes ?? 0;
      if (s.executionMode === ExecutionMode.Sequential) entry.seq += mins;
      else entry.par = Math.max(entry.par, mins);
      byOrder.set(s.order, entry);
    }
    let total = 0;
    for (const entry of byOrder.values()) total += entry.seq + entry.par;
    return total;
  });

  // Required files offered in the case type editor, and the ones ticked for the case type being edited.
  readonly requiredFileOptions = signal<RequiredFile[]>([]);
  readonly loadingRequiredFiles = signal(false);
  readonly selectedFileIds = signal<ReadonlySet<string>>(new Set());
  readonly selectedSubFileIds = signal<ReadonlySet<string>>(new Set());
  // Prerequisite choices for the multi-select dropdowns.
  readonly fileOptions = computed<MultiSelectOption[]>(() =>
    this.requiredFileOptions().map((f) => ({ value: f.id, label: f.name, hint: this.fileTypeLabel(f.fileType) })),
  );

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(Limits.caseCode), Validators.pattern(Patterns.caseCode)],
    }),
    hasSubcases: new FormControl(true, { nonNullable: true }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true }),
    orgUnitId: new FormControl('', { nonNullable: true }),
    durationValue: new FormControl<number | null>(null, { validators: [Validators.min(1)] }),
    durationUnit: new FormControl<DurationUnit>('Days', { nonNullable: true }),
  });

  readonly subForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    order: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(999)] }),
    executionMode: new FormControl<ExecutionMode>(ExecutionMode.Sequential, { nonNullable: true, validators: [Validators.required] }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    orgUnitId: new FormControl('', { nonNullable: true }),
    roleId: new FormControl('', { nonNullable: true }),
    durationValue: new FormControl<number | null>(null, { validators: [Validators.min(1)] }),
    durationUnit: new FormControl<DurationUnit>('Minutes', { nonNullable: true }),
    feeAmount: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
  });

  constructor() {
    this.form.controls.code.valueChanges.pipe(takeUntilDestroyed()).subscribe((val) => {
      const upper = val.toUpperCase();
      if (upper !== val) this.form.controls.code.setValue(upper, { emitEvent: false });
    });
    this.form.controls.hasSubcases.valueChanges.pipe(takeUntilDestroyed()).subscribe((has) => {
      const unit = this.form.controls.orgUnitType;
      unit.setValidators(has ? [] : [Validators.required]);
      unit.updateValueAndValidity({ emitEvent: false });
    });
    this.form.controls.orgUnitType.valueChanges.pipe(takeUntilDestroyed()).subscribe((unitType) => {
      this.selectedCaseUnitType.set(unitType);
      this.dropUnfitUnit(this.form.controls.orgUnitId, unitType);
    });
    this.subForm.controls.orgUnitType.valueChanges.pipe(takeUntilDestroyed()).subscribe((unitType) => {
      this.selectedSubUnitType.set(unitType);
      const currentRoleId = this.subForm.controls.roleId.value;
      if (currentRoleId && !this.roleOptions().some((r) => r.id === currentRoleId && r.orgUnitType === unitType)) {
        this.subForm.controls.roleId.setValue('');
      }
      this.dropUnfitUnit(this.subForm.controls.orgUnitId, unitType);
    });
  }

  private unitsOfType(unitType: OrgUnitType | ''): UnitOption[] {
    return unitType ? this.unitOptions().filter((u) => u.unitType === unitType) : [];
  }

  // A chosen unit must be of the chosen unit type. Skipped until the options have loaded,
  // so opening an editor never clears a saved unit.
  private dropUnfitUnit(control: FormControl<string>, unitType: OrgUnitType | ''): void {
    const unitId = control.value;
    if (!unitId || !this.unitOptions().length) return;
    if (!this.unitOptions().some((u) => u.id === unitId && u.unitType === unitType)) control.setValue('');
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

  formatMinutes(total: number): string {
    const days = Math.floor(total / 1440);
    const hours = Math.floor((total % 1440) / 60);
    const mins = total % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return parts.join(' ');
  }

  openCreate(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(null);
    this.form.reset({ name: '', code: '', hasSubcases: true, orgUnitType: '', orgUnitId: '', durationValue: null, durationUnit: 'Days' });
    this.obligations.set([]);
    this.obligationInput.reset('');
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.selectedFileIds.set(new Set());
    void this.loadRequiredFileOptions();
    void this.loadUnitOptions();
    this.openDialog();
  }

  openEdit(item: CaseType): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(item);
    this.form.reset({
      name: item.name,
      code: item.code,
      hasSubcases: item.hasSubcases,
      orgUnitType: item.orgUnitType ?? '',
      orgUnitId: item.orgUnitId ?? '',
      durationValue: this.splitDuration(item.slaMinutes).value,
      durationUnit: item.slaMinutes ? this.splitDuration(item.slaMinutes).unit : 'Days',
    });
    this.obligations.set([...item.customerObligations]);
    this.obligationInput.reset('');
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.selectedFileIds.set(new Set(item.requiredFiles.map((f) => f.id)));
    void this.loadRequiredFileOptions();
    void this.loadUnitOptions();
    this.openDialog();
  }

  addObligation(event?: Event): void {
    event?.preventDefault(); // Enter in the field must not submit the whole form
    const text = this.obligationInput.value.trim();
    if (!text) return;
    if (!this.obligations().some((o) => o.toLowerCase() === text.toLowerCase())) {
      this.obligations.update((list) => [...list, text]);
    }
    this.obligationInput.reset('');
  }

  removeObligation(index: number): void {
    this.obligations.update((list) => list.filter((_, i) => i !== index));
  }

  fileTypeLabel(type: RequiredFileType): string {
    return RequiredFileTypeOptions.find((t) => t.value === type)?.label ?? type;
  }

  requiredFileNames(item: CaseType): string {
    return item.requiredFiles.map((f) => f.name).join(', ');
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async openSubcases(item: CaseType): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.subError.set(null);
    this.activeCaseType.set(item);
    this.subFormOpen.set(false);
    this.editingSub.set(null);
    this.subcases.set([]);
    const dialog = this.subcaseDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    await this.loadSubcases(item.id);
  }

  closeSubcases(): void {
    this.subcaseDialog()?.nativeElement.close();
  }

  onSubcaseDialogClosed(): void {
    this.activeCaseType.set(null);
    this.subFormOpen.set(false);
    this.subError.set(null);
  }

  startAddSubcase(): void {
    this.subError.set(null);
    this.editingSub.set(null);
    const nextOrder = this.subcases().reduce((max, s) => Math.max(max, s.order), 0) + 1;
    this.subForm.reset({
      name: '',
      order: nextOrder,
      executionMode: ExecutionMode.Sequential,
      orgUnitType: '',
      orgUnitId: '',
      roleId: '',
      durationValue: null,
      durationUnit: 'Minutes',
      feeAmount: null,
    });
    this.subForm.markAsPristine();
    this.subForm.markAsUntouched();
    this.selectedSubFileIds.set(new Set());
    void this.loadRequiredFileOptions();
    this.subFormOpen.set(true);
    setTimeout(() => this.subcaseDialog()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  startEditSubcase(sub: SubcaseDefinition): void {
    this.subError.set(null);
    this.editingSub.set(sub);
    const { value, unit } = this.splitDuration(sub.slaMinutes);
    this.subForm.reset({
      name: sub.name,
      order: sub.order,
      executionMode: sub.executionMode,
      orgUnitType: sub.orgUnitType,
      orgUnitId: sub.orgUnitId ?? '',
      roleId: sub.roleId ?? '',
      durationValue: value,
      durationUnit: unit,
      feeAmount: sub.feeAmount,
    });
    this.subForm.markAsPristine();
    this.subForm.markAsUntouched();
    this.selectedSubFileIds.set(new Set(sub.requiredFiles.map((f) => f.id)));
    void this.loadRequiredFileOptions();
    this.subFormOpen.set(true);
    setTimeout(() => this.subcaseDialog()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  cancelSubForm(): void {
    this.subFormOpen.set(false);
    this.editingSub.set(null);
    this.subError.set(null);
  }

  async saveSubcase(): Promise<void> {
    const ct = this.activeCaseType();
    if (!ct) return;
    this.subError.set(null);
    this.subForm.markAllAsTouched();
    if (this.subForm.invalid) return;

    const v = this.subForm.getRawValue();
    const slaMinutes = this.toMinutes(v.durationValue, v.durationUnit);
    const payload = {
      name: v.name.trim(),
      order: Number(v.order),
      executionMode: v.executionMode,
      orgUnitType: v.orgUnitType,
      orgUnitId: v.orgUnitId || null,
      roleId: v.roleId || null,
      slaMinutes,
      feeAmount: v.feeAmount !== null && v.feeAmount !== undefined && String(v.feeAmount) !== '' ? Number(v.feeAmount) : null,
      isActive: true,
      requiredFileIds: [...this.selectedSubFileIds()],
    };

    this.savingSub.set(true);
    try {
      const editing = this.editingSub();
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/case-types/${ct.id}/subcases/${editing.id}`, {
            ...payload,
            rowVersion: editing.rowVersion,
          }),
        );
      } else {
        await firstValueFrom(this.api.post(`/v1/admin/case-types/${ct.id}/subcases`, payload));
      }
      this.subFormOpen.set(false);
      this.editingSub.set(null);
      await this.loadSubcases(ct.id);
      await this.load();
    } catch (e) {
      this.subError.set(this.errorMessage(e, 'Could not save this subcase.'));
    } finally {
      this.savingSub.set(false);
    }
  }

  async deleteSubcase(sub: SubcaseDefinition): Promise<void> {
    const ct = this.activeCaseType();
    if (!ct) return;
    this.subError.set(null);
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${sub.name}”?`,
      text: 'This stage will be removed from the case type. This cannot be undone.',
      action: () => firstValueFrom(this.api.delete(`/v1/admin/case-types/${ct.id}/subcases/${sub.id}`)),
      errorMessage: e => this.errorMessage(e, 'Could not delete this subcase.'),
      // The subcase list is an open modal <dialog>; anything outside it is hidden and inert.
      target: this.subcaseDialog()?.nativeElement,
    });
    if (!deleted) return;
    await this.loadSubcases(ct.id);
    await this.load();
  }

  async askDelete(item: CaseType): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${item.name}”?`,
      text: item.subcaseCount
        ? `It still has ${item.subcaseCount} subcase(s); remove them first, or deactivate it instead.`
        : 'This cannot be undone.',
      action: () => firstValueFrom(this.api.delete(`/v1/admin/case-types/${item.id}`)),
      errorMessage: e => this.errorMessage(e, 'Could not delete this case type.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${item.name}”.`);
    await this.load();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const values = this.form.getRawValue();
    const editing = this.editing();
    const customerObligations = this.obligations();
    const requiredFileIds = [...this.selectedFileIds()];
    const hasSubcases = values.hasSubcases;
    // With subcases the stages decide unit and duration, so the case type's own values are not sent.
    const orgUnitType = hasSubcases ? null : values.orgUnitType || null;
    const orgUnitId = hasSubcases ? null : values.orgUnitId || null;
    const slaMinutes = hasSubcases ? null : this.toMinutes(values.durationValue, values.durationUnit);
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/case-types/${editing.id}`, {
            name: values.name.trim(),
            code: values.code.trim().toUpperCase(),
            customerObligations,
            requiredFileIds,
            hasSubcases,
            orgUnitType,
            orgUnitId,
            slaMinutes,
            isActive: editing.isActive,
            rowVersion: editing.rowVersion,
          }),
        );
        this.success.set(`Updated “${values.name.trim()}”.`);
      } else {
        await firstValueFrom(
          this.api.post('/v1/admin/case-types', {
            name: values.name.trim(),
            code: values.code.trim().toUpperCase(),
            customerObligations,
            requiredFileIds,
            hasSubcases,
            orgUnitType,
            orgUnitId,
            slaMinutes,
            isActive: true,
          }),
        );
        this.success.set(`Created “${values.name.trim()}”.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this case type.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActive(item: CaseType): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    try {
      await firstValueFrom(
        this.api.put(`/v1/admin/case-types/${item.id}`, {
          name: item.name,
          code: item.code,
          customerObligations: item.customerObligations,
          hasSubcases: item.hasSubcases,
          orgUnitType: item.orgUnitType,
          orgUnitId: item.orgUnitId,
          slaMinutes: item.slaMinutes,
          isActive: !item.isActive,
          rowVersion: item.rowVersion,
        }),
      );
      this.success.set(`${item.isActive ? 'Deactivated' : 'Activated'} “${item.name}”.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update status.'));
    }
  }


  private toMinutes(value: number | null, unit: DurationUnit): number | null {
    if (value === null || value === undefined || String(value) === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (unit === 'Days') return Math.round(n * 1440);
    if (unit === 'Hours') return Math.round(n * 60);
    return Math.round(n);
  }

  private splitDuration(minutes: number | null): { value: number | null; unit: DurationUnit } {
    if (!minutes || minutes <= 0) return { value: null, unit: 'Minutes' };
    if (minutes % 1440 === 0) return { value: minutes / 1440, unit: 'Days' };
    if (minutes % 60 === 0) return { value: minutes / 60, unit: 'Hours' };
    return { value: minutes, unit: 'Minutes' };
  }

  private parseLines(text: string): string[] {
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async loadSubcases(caseTypeId: string): Promise<void> {
    this.loadingSubs.set(true);
    try {
      const [subcases, roles, units] = await Promise.all([
        firstValueFrom(this.api.get<SubcaseDefinition[]>(`/v1/admin/case-types/${caseTypeId}/subcases`)),
        firstValueFrom(this.api.get<SubcaseRoleOption[]>('/v1/admin/case-types/role-options')),
        firstValueFrom(this.api.get<UnitOption[]>('/v1/admin/case-types/unit-options')),
      ]);
      this.subcases.set(subcases);
      this.roleOptions.set(roles);
      this.unitOptions.set(units);
    } catch (e) {
      this.subError.set(this.errorMessage(e, 'Could not load subcases.'));
    } finally {
      this.loadingSubs.set(false);
    }
  }

  private async loadUnitOptions(): Promise<void> {
    try {
      this.unitOptions.set(await firstValueFrom(this.api.get<UnitOption[]>('/v1/admin/case-types/unit-options')));
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not load organization units.'));
    }
  }

  private async loadRequiredFileOptions(): Promise<void> {
    this.loadingRequiredFiles.set(true);
    try {
      this.requiredFileOptions.set(await firstValueFrom(this.api.get<RequiredFile[]>('/v1/admin/required-files')));
    } catch (e) {
      const message = this.errorMessage(e, 'Could not load required files.');
      if (this.subFormOpen()) this.subError.set(message);
      else this.dialogError.set(message);
    } finally {
      this.loadingRequiredFiles.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const catalog = await firstValueFrom(this.api.get<CaseTypeCatalog>('/v1/admin/case-types'));
      this.activeYearName.set(catalog.activeBudgetYearName);
      this.activeYearToken.set(catalog.activeBudgetYearToken);
      this.items.set(catalog.items);
      const active = this.activeCaseType();
      if (active) {
        const refreshed = catalog.items.find((i) => i.id === active.id);
        if (refreshed) this.activeCaseType.set(refreshed);
      }
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load case types.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
