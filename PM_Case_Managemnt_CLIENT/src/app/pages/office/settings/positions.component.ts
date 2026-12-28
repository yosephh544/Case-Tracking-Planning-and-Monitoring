import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { Position } from '../../../shared/models/admin.models';
import { OrgUnitType, OrgUnitTypeOptions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { naturalOrder } from '../../../shared/utils/natural-order';

interface PositionGroup {
  unitType: OrgUnitType;
  positions: Position[];
}

@Component({
  selector: 'app-positions',
  standalone: false,
  templateUrl: './positions.component.html',
  styleUrl: './positions.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class PositionsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly skeletonRows = [1, 2, 3];

  readonly positions = signal<Position[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<Position | null>(null);
  readonly typeFilter = signal<OrgUnitType | ''>('');

  // Positions under their unit type, in organization order (Organization first, Unit last).
  readonly groups = computed<PositionGroup[]>(() => {
    const filter = this.typeFilter();
    return this.unitTypes
      .filter((type) => !filter || type === filter)
      .map((unitType) => ({
        unitType,
        positions: this.positions()
          .filter((p) => p.unitType === unitType)
          .sort((a, b) => naturalOrder.compare(a.name, b.name)),
      }))
      .filter((g) => g.positions.length);
  });

  readonly form = new FormGroup({
    unitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    isActive: new FormControl(true, { nonNullable: true }),
  });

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

  openCreate(unitType?: OrgUnitType): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({ unitType: unitType ?? (this.typeFilter() || ''), name: '', isActive: true });
    this.form.controls.unitType.enable();
    this.openDialog();
  }

  openEdit(position: Position): void {
    this.resetMessages();
    this.editing.set(position);
    this.form.reset({ unitType: position.unitType, name: position.name, isActive: position.isActive });
    // Employees hold positions of their own unit's type, so a held position keeps its type.
    if (position.employeeCount) this.form.controls.unitType.disable();
    else this.form.controls.unitType.enable();
    this.openDialog();
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const v = this.form.getRawValue();
    const editing = this.editing();
    const body = { unitType: v.unitType, name: v.name.trim().replace(/\s+/g, ' '), isActive: v.isActive };
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(this.api.put(`/v1/admin/positions/${editing.id}`, { ...body, rowVersion: editing.rowVersion }));
        this.success.set(`Updated “${body.name}”.`);
      } else {
        await firstValueFrom(this.api.post('/v1/admin/positions', body));
        this.success.set(`Added “${body.name}”.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this position.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActive(position: Position): Promise<void> {
    this.resetMessages();
    const activate = !position.isActive;
    const done = await this.confirm.confirmAction({
      title: `${activate ? 'Activate' : 'Deactivate'} “${position.name}”?`,
      text: activate ? undefined : 'Employees who hold it keep it, but it will no longer be offered.',
      confirmText: activate ? 'Activate' : 'Deactivate',
      tone: activate ? 'primary' : 'danger',
      action: () =>
        firstValueFrom(
          this.api.put(`/v1/admin/positions/${position.id}`, {
            name: position.name,
            unitType: position.unitType,
            isActive: activate,
            rowVersion: position.rowVersion,
          }),
        ),
      errorMessage: (e) => this.errorMessage(e, 'Could not update this position.'),
    });
    if (!done) return;
    this.success.set(`${activate ? 'Activated' : 'Deactivated'} “${position.name}”.`);
    await this.load();
  }

  async deletePosition(position: Position): Promise<void> {
    this.resetMessages();
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${position.name}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/positions/${position.id}`)),
      errorMessage: (e) => this.errorMessage(e, 'Could not delete this position.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${position.name}”.`);
    await this.load();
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
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.positions.set(await firstValueFrom(this.api.get<Position[]>('/v1/admin/positions')));
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load positions.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
