import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { ServiceArea, UnitOption } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { groupAreasByParent } from '../../../shared/utils/area-tree';
import { naturalOrder } from '../../../shared/utils/natural-order';
import { groupUnitsByParent } from '../../../shared/utils/org-tree';

interface AreaRow {
  area: ServiceArea;
  depth: number;
  childCount: number;
  /** Name of the unit serving the area: its own, or the nearest one set above it. */
  servedBy: string | null;
  inherited: boolean;
}

/** Names separated by commas (, or the Ethiopic ፣); blanks and repeats are dropped. */
export function splitAreaNames(value: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of value.split(/[,፣]/)) {
    const name = part.trim().replace(/\s+/g, ' ');
    const key = name.toLowerCase();
    if (name && !seen.has(key)) {
      seen.add(key);
      names.push(name);
    }
  }
  return names;
}

function areaNames(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value ?? '';
  const names = splitAreaNames(value);
  if (!names.length) return value ? { blank: true } : null;
  if (names.some((n) => n.length > Limits.name)) return { tooLong: true };
  if (names.length > Limits.serviceAreaBatch) return { tooMany: true };
  return null;
}

@Component({
  selector: 'app-service-areas',
  standalone: false,
  templateUrl: './service-areas.component.html',
  styleUrl: './service-areas.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class ServiceAreasComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3];

  readonly areas = signal<ServiceArea[]>([]);
  readonly units = signal<UnitOption[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<ServiceArea | null>(null);
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  readonly query = signal('');
  readonly searching = computed(() => this.query().trim().length > 0);

  readonly form = new FormGroup({
    parentId: new FormControl('', { nonNullable: true }),
    // A single name when editing; one or more, comma-separated, when adding.
    names: new FormControl('', { nonNullable: true, validators: [Validators.required, areaNames] }),
    orgUnitId: new FormControl('', { nonNullable: true }),
    isActive: new FormControl(true, { nonNullable: true }),
  });
  private readonly formParentId = toSignal(this.form.controls.parentId.valueChanges, { initialValue: '' });
  private readonly formNames = toSignal(this.form.controls.names.valueChanges, { initialValue: '' });
  readonly namesCount = computed(() => splitAreaNames(this.formNames()).length);

  private readonly byId = computed(() => new Map(this.areas().map((a) => [a.id, a])));

  // Sub-areas of each area (null key: top level), in natural name order.
  private readonly children = computed(() => {
    const byId = this.byId();
    const map = new Map<string | null, ServiceArea[]>();
    for (const area of this.areas()) {
      const key = area.parentId && byId.has(area.parentId) ? area.parentId : null;
      let list = map.get(key);
      if (!list) map.set(key, (list = []));
      list.push(area);
    }
    for (const list of map.values()) list.sort((a, b) => naturalOrder.compare(a.name, b.name));
    return map;
  });

  readonly hasNested = computed(() => this.areas().some((a) => a.parentId));
  readonly allExpanded = computed(() => {
    const expanded = this.expanded();
    return [...this.children().keys()].every((id) => id === null || expanded.has(id));
  });

  // While searching: the matches, the areas above them and everything under them, all open.
  private readonly searchScope = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return null;
    const children = this.children();
    const ids = new Set<string>();
    const walked = new Set<string>();
    const addBelow = (id: string): void => {
      if (walked.has(id)) return;
      walked.add(id);
      for (const child of children.get(id) ?? []) {
        ids.add(child.id);
        addBelow(child.id);
      }
    };
    for (const area of this.areas()) {
      if (!`${area.name} ${area.orgUnitName ?? ''}`.toLowerCase().includes(q)) continue;
      for (const a of this.lineage(area.id)) ids.add(a.id);
      addBelow(area.id);
    }
    return ids;
  });

  readonly rows = computed<AreaRow[]>(() => {
    const children = this.children();
    const scope = this.searchScope();
    const expanded = this.expanded();
    const rows: AreaRow[] = [];
    const walk = (parentId: string | null, depth: number, inheritedUnit: string | null): void => {
      for (const area of children.get(parentId) ?? []) {
        if (scope && !scope.has(area.id)) continue;
        const kids = children.get(area.id) ?? [];
        const servedBy = area.orgUnitId ? area.orgUnitName : inheritedUnit;
        rows.push({ area, depth, childCount: kids.length, servedBy, inherited: !area.orgUnitId && !!servedBy });
        if (kids.length && (scope || expanded.has(area.id))) walk(area.id, depth + 1, servedBy);
      }
    };
    walk(null, 0, null);
    return rows;
  });

  // Where an area can go: anywhere except under itself or one of its own sub-areas,
  // listed under their parent area.
  readonly parentGroups = computed(() => {
    const editing = this.editing();
    const excluded = new Set<string>();
    if (editing) {
      const children = this.children();
      const exclude = (id: string): void => {
        excluded.add(id);
        for (const child of children.get(id) ?? []) if (!excluded.has(child.id)) exclude(child.id);
      };
      exclude(editing.id);
    }
    return groupAreasByParent(this.areas().filter((a) => !excluded.has(a.id)));
  });

  // The unit an area gets from above when it has none of its own.
  readonly inheritedUnitName = computed(() => {
    const parentId = this.formParentId();
    return parentId ? (this.lineage(parentId).find((a) => a.orgUnitId)?.orgUnitName ?? null) : null;
  });

  // Units listed under their parent unit.
  readonly unitGroups = computed(() => groupUnitsByParent(this.units()));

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

  isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  toggle(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  toggleAll(): void {
    this.expanded.set(this.allExpanded() ? new Set() : new Set([...this.children().keys()].filter((id) => id !== null)));
  }

  namesError(): string | null {
    const c = this.form.controls.names;
    if (!c.touched || c.valid) return null;
    if (c.hasError('tooLong')) return `Each name must be at most ${Limits.name} characters.`;
    if (c.hasError('tooMany')) return `Add at most ${Limits.serviceAreaBatch} areas at a time.`;
    return this.editing() ? 'Enter a name.' : 'Enter at least one name.';
  }

  openCreate(parent?: ServiceArea): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({ parentId: parent?.id ?? '', names: '', orgUnitId: '', isActive: true });
    this.openDialog();
  }

  openEdit(area: ServiceArea): void {
    this.resetMessages();
    this.editing.set(area);
    this.form.reset({ parentId: area.parentId ?? '', names: area.name, orgUnitId: area.orgUnitId ?? '', isActive: area.isActive });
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
    const body = { parentId: v.parentId || null, orgUnitId: v.orgUnitId || null, isActive: v.isActive };
    this.saving.set(true);
    try {
      if (editing) {
        const name = v.names.trim().replace(/\s+/g, ' ');
        await firstValueFrom(
          this.api.put(`/v1/admin/service-areas/${editing.id}`, { ...body, name, rowVersion: editing.rowVersion }),
        );
        this.success.set(`Updated “${name}”.`);
      } else {
        const names = splitAreaNames(v.names);
        await firstValueFrom(this.api.post('/v1/admin/service-areas', { ...body, names }));
        this.success.set(names.length === 1 ? `Added “${names[0]}”.` : `Added ${names.length} areas.`);
      }
      // Show where the area now sits.
      if (body.parentId) this.reveal(body.parentId);
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this area.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActive(area: ServiceArea): Promise<void> {
    this.resetMessages();
    const activate = !area.isActive;
    const below = this.countBelow(area.id);
    const done = await this.confirm.confirmAction({
      title: `${activate ? 'Activate' : 'Deactivate'} “${area.name}”?`,
      text: activate
        ? undefined
        : below
          ? `It and its ${below} sub-area${below === 1 ? '' : 's'} will no longer be offered when registering a case.`
          : 'It will no longer be offered when registering a case.',
      confirmText: activate ? 'Activate' : 'Deactivate',
      tone: activate ? 'primary' : 'danger',
      action: () =>
        firstValueFrom(
          this.api.put(`/v1/admin/service-areas/${area.id}`, {
            name: area.name,
            parentId: area.parentId,
            orgUnitId: area.orgUnitId,
            isActive: activate,
            rowVersion: area.rowVersion,
          }),
        ),
      errorMessage: (e) => this.errorMessage(e, 'Could not update this area.'),
    });
    if (!done) return;
    this.success.set(`${activate ? 'Activated' : 'Deactivated'} “${area.name}”.`);
    await this.load();
  }

  async deleteArea(area: ServiceArea): Promise<void> {
    this.resetMessages();
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${area.name}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/service-areas/${area.id}`)),
      errorMessage: (e) => this.errorMessage(e, 'Could not delete this area.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${area.name}”.`);
    await this.load();
  }

  /** The area, then each area above it. */
  private lineage(id: string): ServiceArea[] {
    const byId = this.byId();
    const chain: ServiceArea[] = [];
    for (let area = byId.get(id); area && !chain.includes(area); area = area.parentId ? byId.get(area.parentId) : undefined) {
      chain.push(area);
    }
    return chain;
  }

  private countBelow(id: string): number {
    const kids = this.children().get(id) ?? [];
    return kids.reduce((sum, child) => sum + 1 + this.countBelow(child.id), 0);
  }

  // Opens the area and every area above it.
  private reveal(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      for (const a of this.lineage(id)) next.add(a.id);
      return next;
    });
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
    setTimeout(() => dialog?.querySelector<HTMLElement>('.sa-names')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [areas, units] = await Promise.all([
        firstValueFrom(this.api.get<ServiceArea[]>('/v1/admin/service-areas')),
        firstValueFrom(this.api.get<UnitOption[]>('/v1/admin/service-areas/unit-options')),
      ]);
      this.areas.set(areas);
      this.units.set(units);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load service areas.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
