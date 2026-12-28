import { Component, ElementRef, HostListener, OnInit, ViewEncapsulation, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../shared/models/api-response';
import { CaseRoutingOverview, CaseRoutingRule, RoutingCaseTypeOption, RoutingUnitOption } from '../../../shared/models/admin.models';
import { OrgUnitType } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';

// Where new cases go: a case type, or one of its subcases, to an exact unit. The unit list only offers
// units of the type the chosen stage needs; the API checks the same rule.
@Component({
  selector: 'app-case-routing',
  standalone: false,
  templateUrl: './case-routing.component.html',
  styleUrl: './case-routing.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class CaseRoutingComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly skeletonRows = [1, 2, 3];

  readonly overview = signal<CaseRoutingOverview | null>(null);
  readonly rules = computed(() => this.overview()?.rules ?? []);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly toggling = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<CaseRoutingRule | null>(null);

  readonly form = new FormGroup({
    caseTypeId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    subcaseDefinitionId: new FormControl('', { nonNullable: true }),
    orgUnitId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

  // Zoneless: read form state through signals so the template follows every change.
  private readonly formEvents = toSignal(this.form.events);
  private readonly formValue = computed(() => {
    this.formEvents();
    return this.form.getRawValue();
  });

  readonly caseType = computed<RoutingCaseTypeOption | null>(() => {
    const id = this.formValue().caseTypeId;
    return this.overview()?.caseTypes.find((t) => t.id === id) ?? null;
  });

  // The unit types the chosen stage (or the whole case type) is handled by.
  readonly allowedTypes = computed<OrgUnitType[]>(() => {
    const type = this.caseType();
    if (!type) return [];
    const subcaseId = this.formValue().subcaseDefinitionId;
    if (subcaseId) {
      const subcase = type.subcases.find((s) => s.id === subcaseId);
      return subcase ? [subcase.orgUnitType] : [];
    }
    if (!type.hasSubcases) return type.orgUnitType ? [type.orgUnitType] : [];
    return [...new Set(type.subcases.map((s) => s.orgUnitType))];
  });

  readonly unitOptions = computed<RoutingUnitOption[]>(() => {
    const types = this.allowedTypes();
    return (this.overview()?.units ?? []).filter((u) => types.includes(u.unitType));
  });

  readonly isActive = computed(() => this.formValue().isActive);
  readonly caseTypeError = computed(() => this.invalid('caseTypeId'));
  readonly unitError = computed(() => this.invalid('orgUnitId'));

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

  unitLabel(u: RoutingUnitOption): string {
    return u.parentName ? `${u.name} · ${u.parentName}` : u.name;
  }

  openCreate(): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({ caseTypeId: '', subcaseDefinitionId: '', orgUnitId: '', isActive: true });
    this.openDialog();
  }

  openEdit(rule: CaseRoutingRule): void {
    this.resetMessages();
    this.editing.set(rule);
    this.form.reset({
      caseTypeId: rule.caseTypeId,
      subcaseDefinitionId: rule.subcaseDefinitionId ?? '',
      orgUnitId: rule.orgUnitId,
      isActive: rule.isActive,
    });
    this.openDialog();
  }

  // A new case type starts at "All subcases"; a unit that no longer fits is cleared.
  onCaseTypeChange(): void {
    this.form.controls.subcaseDefinitionId.setValue('');
    this.dropUnfitUnit();
  }

  dropUnfitUnit(): void {
    const unitId = this.form.controls.orgUnitId.value;
    if (unitId && !this.unitOptions().some((u) => u.id === unitId)) this.form.controls.orgUnitId.setValue('');
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const v = this.form.getRawValue();
    const editing = this.editing();
    const body = {
      caseTypeId: v.caseTypeId,
      subcaseDefinitionId: v.subcaseDefinitionId || null,
      orgUnitId: v.orgUnitId,
      isActive: v.isActive,
    };
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(this.api.put(`/v1/admin/case-routing/${editing.id}`, { ...body, rowVersion: editing.rowVersion }));
        this.success.set('Routing rule saved.');
      } else {
        await firstValueFrom(this.api.post('/v1/admin/case-routing', body));
        this.success.set('Routing rule created.');
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this routing rule.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggle(rule: CaseRoutingRule, input: HTMLInputElement): Promise<void> {
    this.resetMessages();
    this.toggling.set(rule.id);
    try {
      await firstValueFrom(
        this.api.put(`/v1/admin/case-routing/${rule.id}`, {
          caseTypeId: rule.caseTypeId,
          subcaseDefinitionId: rule.subcaseDefinitionId,
          orgUnitId: rule.orgUnitId,
          isActive: input.checked,
          rowVersion: rule.rowVersion,
        }),
      );
      await this.load();
    } catch (e) {
      input.checked = rule.isActive;
      this.error.set(this.errorMessage(e, 'Could not change this routing rule.'));
    } finally {
      this.toggling.set(null);
    }
  }

  async deleteRule(rule: CaseRoutingRule): Promise<void> {
    this.resetMessages();
    const deleted = await this.confirm.confirmDelete({
      title: `Delete the rule for “${rule.subcaseName ?? rule.caseTypeName}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/case-routing/${rule.id}`)),
      errorMessage: (e) => this.errorMessage(e, 'Could not delete this routing rule.'),
    });
    if (!deleted) return;
    this.success.set('Routing rule deleted.');
    await this.load();
  }

  private invalid(name: keyof typeof this.form.controls): boolean {
    this.formEvents();
    const c = this.form.controls[name];
    return c.touched && c.invalid;
  }

  private resetMessages(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
  }

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.overview.set(await firstValueFrom(this.api.get<CaseRoutingOverview>('/v1/admin/case-routing')));
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load routing rules.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
