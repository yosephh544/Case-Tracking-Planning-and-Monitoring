import { Component, ElementRef, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IconName } from '../../../shared/components/icon/icon.component';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { OrganizationUnit } from '../../../shared/models/admin.models';
import { OrgUnitType, OrgUnitTypeOptions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { OrgChartNode, buildOrgTree } from '../../../shared/utils/org-tree';

@Component({
  selector: 'app-organization-units',
  standalone: false,
  templateUrl: './organization-units.component.html',
  styleUrl: './organization-units.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class OrganizationUnitsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly skeletonRows = [1, 2, 3];

  readonly units = signal<OrganizationUnit[]>([]);
  readonly search = signal('');
  readonly typeFilter = signal<OrgUnitType | 'all'>('all');
  readonly viewMode = signal<'chart' | 'list'>('chart');
  readonly chartZoom = signal(1);
  readonly zoomPercent = computed(() => Math.round(this.chartZoom() * 100));
  readonly minZoom = 0.6;
  readonly maxZoom = 1.5;

  readonly editingId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly editingUnit = computed(() => this.units().find((unit) => unit.id === this.editingId()) ?? null);

  readonly tree = computed(() => {
    const nodes: OrgChartNode[] = this.units().map((unit) => {
      const assignedJobs = unit.assignedJobs ?? 0;
      const completedJobs = unit.completedJobs ?? 0;
      return {
        id: unit.id,
        parentUnitId: unit.parentUnitId,
        name: unit.name,
        unitType: unit.unitType,
        path: unit.path,
        performance: assignedJobs > 0
          ? { score: unit.performance ?? 0, band: unit.band ?? 'empty', assignedJobs, completedJobs }
          : undefined,
      };
    });
    return buildOrgTree(nodes);
  });

  readonly childCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const unit of this.units()) {
      if (unit.parentUnitId) counts.set(unit.parentUnitId, (counts.get(unit.parentUnitId) ?? 0) + 1);
    }
    return counts;
  });

  readonly hasActiveFilter = computed(() => this.search().trim().length > 0 || this.typeFilter() !== 'all');

  readonly filteredUnits = computed(() => {
    const term = this.search().trim().toLowerCase();
    const type = this.typeFilter();
    return this.units().filter((unit) => {
      if (type !== 'all' && unit.unitType !== type) return false;
      if (!term) return true;
      return unit.name.toLowerCase().includes(term) || unit.unitType.toLowerCase().includes(term);
    });
  });

  readonly matchIds = computed<ReadonlySet<string> | null>(() => {
    if (!this.hasActiveFilter()) return null;
    return new Set(this.filteredUnits().map((u) => u.id));
  });

  readonly stats = computed(() => {
    const all = this.units();
    const levels = all.reduce((max, u) => Math.max(max, this.depth(u.path) + 1), 0);
    const typesInUse = new Set(all.map((u) => u.unitType)).size;
    return { total: all.length, levels, typesInUse };
  });

  readonly availableTypes = computed(() => {
    const present = new Set(this.units().map((u) => u.unitType));
    return this.unitTypes.filter((t) => present.has(t));
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    unitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    parentUnitId: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load();
  }

  depth(path: string): number {
    return Math.max(0, path.split('/').filter(Boolean).length - 1);
  }

  childrenOf(id: string): number {
    return this.childCounts().get(id) ?? 0;
  }

  typeIcon(type: OrgUnitType): IconName {
    if (type === OrgUnitType.Organization) return 'building';
    if (type === OrgUnitType.Team) return 'users';
    if (type === OrgUnitType.Branch) return 'globe';
    return 'layers';
  }

  clearFilters(): void {
    this.search.set('');
    this.typeFilter.set('all');
  }

  zoomBy(delta: number): void {
    this.chartZoom.update((zoom) => {
      const next = Math.round((zoom + delta) * 10) / 10;
      return Math.min(this.maxZoom, Math.max(this.minZoom, next));
    });
  }

  resetZoom(): void {
    this.chartZoom.set(1);
  }

  openCreate(parentId?: string): void {
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editingId.set(null);
    this.form.controls.parentUnitId.setValidators([Validators.required]);
    this.form.controls.parentUnitId.updateValueAndValidity();
    const defaultType = parentId ? OrgUnitType.Department : (this.units().length ? OrgUnitType.Department : OrgUnitType.Organization);
    this.form.reset({ name: '', unitType: defaultType, parentUnitId: parentId ?? this.units()[0]?.id ?? '' });
    this.openDialog();
  }

  openEdit(unit: Pick<OrgChartNode, 'id' | 'name' | 'unitType' | 'parentUnitId'>): void {
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editingId.set(unit.id);
    this.form.controls.parentUnitId.clearValidators();
    this.form.controls.parentUnitId.updateValueAndValidity();
    const current = this.units().find((u) => u.id === unit.id);
    this.form.reset({
      name: current?.name ?? unit.name,
      unitType: current?.unitType ?? unit.unitType,
      parentUnitId: current?.parentUnitId ?? unit.parentUnitId ?? '',
    });
    this.openDialog();
  }

  closeForm(): void {
    this.editorDialog()?.nativeElement.close();
  }

  onDialogClosed(): void {
    this.dialogError.set(null);
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.success.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || (!this.editingId() && !this.form.controls.parentUnitId.value)) {
      this.form.controls.parentUnitId.markAsTouched();
      return;
    }

    const values = this.form.getRawValue();
    this.saving.set(true);
    try {
      if (this.editingId()) {
        await firstValueFrom(
          this.api.put(`/v1/admin/org-units/${this.editingId()}`, {
            name: values.name.trim(),
            unitType: values.unitType,
          }),
        );
        this.success.set(`Updated “${values.name.trim()}”.`);
      } else {
        await firstValueFrom(
          this.api.post('/v1/admin/org-units', {
            name: values.name.trim(),
            unitType: values.unitType,
            parentUnitId: values.parentUnitId,
          }),
        );
        this.success.set(`Created “${values.name.trim()}”.`);
      }
      this.closeForm();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this organization unit.'));
    } finally {
      this.saving.set(false);
    }
  }

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.units.set(await firstValueFrom(this.api.get<OrganizationUnit[]>('/v1/admin/org-units')));
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load organization units.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
