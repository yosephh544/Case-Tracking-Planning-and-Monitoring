import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { OrganizationUnit } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';
import { OrgChartNode, buildOrgTree } from '../../../shared/utils/org-tree';

@Component({
  selector: 'app-organization-units',
  standalone: false,
  templateUrl: './organization-units.component.html',
  styleUrl: './organization-units.component.css',
})
export class OrganizationUnitsComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3, 4];
  readonly units = signal<OrganizationUnit[]>([]);
  readonly tree = computed(() => {
    const nodes: OrgChartNode[] = this.units().map((unit) => ({
      id: unit.id,
      parentUnitId: unit.parentUnitId,
      name: unit.name,
      unitType: unit.unitType,
      path: unit.path,
    }));
    return buildOrgTree(nodes);
  });
  readonly editingId = signal<string | null>(null);
  readonly editingUnit = computed(() => this.units().find((unit) => unit.id === this.editingId()) ?? null);
  readonly formOpen = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    unitType: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.unitType)] }),
    parentUnitId: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.load();
  }

  depth(path: string): number {
    return Math.max(0, path.split('/').filter(Boolean).length - 1);
  }

  openCreate(parentId?: string): void {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(null);
    this.form.controls.parentUnitId.setValidators([Validators.required]);
    this.form.controls.parentUnitId.updateValueAndValidity();
    this.form.reset({ name: '', unitType: '', parentUnitId: parentId ?? this.units()[0]?.id ?? '' });
    this.formOpen.set(true);
  }

  openEdit(unit: OrgChartNode): void {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(unit.id);
    this.form.controls.parentUnitId.clearValidators();
    this.form.controls.parentUnitId.updateValueAndValidity();
    this.form.reset({ name: unit.name, unitType: unit.unitType, parentUnitId: unit.parentUnitId ?? '' });
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  async save(): Promise<void> {
    this.error.set(null);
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
        await firstValueFrom(this.api.put(`/v1/admin/org-units/${this.editingId()}`, {
          name: values.name,
          unitType: values.unitType,
        }));
        this.success.set('Organization unit updated.');
      } else {
        await firstValueFrom(this.api.post('/v1/admin/org-units', {
          name: values.name,
          unitType: values.unitType,
          parentUnitId: values.parentUnitId,
        }));
        this.success.set('Organization unit created.');
      }
      this.formOpen.set(false);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not save this organization unit.'));
    } finally {
      this.saving.set(false);
    }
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
