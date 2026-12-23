import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { AdminRole, PermissionModule } from '../../../shared/models/admin.models';
import { OrgUnitType, OrgUnitTypeOptions } from '../../../shared/models/enums';
import { IconName } from '../../../shared/components/icon/icon.component';
import { ApiService } from '../../../shared/services/api.service';

export type RoleFilter = 'all' | 'active' | 'unassigned';
export type EditorMode = 'empty' | 'create' | 'edit';
export type ListTab = 'available' | 'assigned';
export type ToneName = 'blue' | 'violet' | 'teal' | 'amber' | 'rose';

export interface CatalogPermission {
  key: string;
  name: string;
  description: string;
  moduleKey: string;
  moduleName: string;
  tone: ToneName;
  icon: IconName;
  isCatalog: boolean;
}

export interface ModuleFilterChip {
  key: string;
  name: string;
  count: number;
  tone: ToneName;
}

export interface RolePreset {
  id: 'blank' | 'readonly' | 'full';
  label: string;
  hint: string;
  icon: IconName;
  keys: string[];
}

interface PendingAction {
  run: () => void;
}

const ROLE_TONES: ToneName[] = ['violet', 'blue', 'teal', 'amber', 'rose'];

@Component({
  selector: 'app-role-management',
  standalone: false,
  templateUrl: './role-management.component.html',
  styleUrl: './role-management.component.css',
})
export class RoleManagementComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly studio = viewChild<ElementRef<HTMLElement>>('studio');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly discardDialog = viewChild<ElementRef<HTMLDialogElement>>('discardDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly skeletonRows = [1, 2, 3];

  // Remote data
  readonly roles = signal<AdminRole[]>([]);
  readonly modules = signal<PermissionModule[]>([]);

  // Request & feedback state
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly announcement = signal('');

  // Left-pane role directory state
  readonly roleSearch = signal('');
  readonly roleFilter = signal<RoleFilter>('all');
  readonly roleTypeFilter = signal<OrgUnitType | 'all'>('all');

  // Right-pane studio state
  readonly mode = signal<EditorMode>('empty');
  readonly editingId = signal<string | null>(null);
  readonly detailsExpanded = signal(false);
  readonly savingDetails = signal(false);
  readonly activeTab = signal<ListTab>('available');
  readonly pendingAction = signal<PendingAction | null>(null);
  readonly roleToDelete = signal<AdminRole | null>(null);

  // Saved snapshot for dirty/diff tracking
  readonly originalName = signal('');
  readonly originalDescription = signal('');
  readonly originalOrgUnitType = signal<OrgUnitType | ''>('');
  readonly originalKeys = signal<string[]>([]);

  // Working form values mirrored as signals for reactive computed diffing
  readonly draftName = signal('');
  readonly draftDescription = signal('');
  readonly draftOrgUnitType = signal<OrgUnitType | ''>('');
  readonly assignedKeys = signal<string[]>([]);

  // Dual-list filter & selection state
  readonly availableSearch = signal('');
  readonly availableModule = signal<string>('all');
  readonly assignedSearch = signal('');
  readonly assignedModule = signal<string>('all');
  readonly checkedAvailable = signal<string[]>([]);
  readonly checkedAssigned = signal<string[]>([]);
  readonly lastAvailableKey = signal<string | null>(null);
  readonly lastAssignedKey = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.roleName)] }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.description)] }),
  });

  // Catalog maps & derived views
  readonly catalogList = computed<CatalogPermission[]>(() =>
    this.modules().flatMap((mod) => {
      const tone = this.moduleTone(mod.key);
      const icon = this.moduleIcon(mod.key);
      return mod.permissions.map((p) => ({
        key: p.key,
        name: p.name,
        description: p.description,
        moduleKey: mod.key,
        moduleName: mod.name,
        tone,
        icon,
        isCatalog: true,
      }));
    }),
  );

  readonly catalogMap = computed(() => new Map(this.catalogList().map((item) => [item.key, item] as const)));

  readonly totalPermissions = computed(() => this.catalogList().length);

  readonly editingRole = computed<AdminRole | null>(() => {
    const id = this.editingId();
    return id ? (this.roles().find((r) => r.id === id) ?? null) : null;
  });

  // Include any legacy/outside-catalog permissions currently assigned to the edited role so they stay visible.
  private readonly allPoolPermissions = computed<CatalogPermission[]>(() => {
    const map = this.catalogMap();
    const extras: CatalogPermission[] = [];
    const seen = new Set<string>();
    for (const key of this.assignedKeys()) {
      if (!map.has(key) && !seen.has(key)) {
        seen.add(key);
        extras.push({
          key,
          name: key,
          description: key,
          moduleKey: 'other',
          moduleName: 'Outside catalog',
          tone: 'amber',
          icon: 'info',
          isCatalog: false,
        });
      }
    }
    return [...this.catalogList(), ...extras];
  });

  readonly assignedKeySet = computed(() => new Set(this.assignedKeys()));
  readonly originalKeySet = computed(() => new Set(this.originalKeys()));
  readonly checkedAvailableSet = computed(() => new Set(this.checkedAvailable()));
  readonly checkedAssignedSet = computed(() => new Set(this.checkedAssigned()));

  readonly availableAll = computed(() => {
    const assigned = this.assignedKeySet();
    return this.allPoolPermissions().filter((p) => !assigned.has(p.key));
  });

  readonly assignedAll = computed(() => {
    const assigned = this.assignedKeySet();
    return this.allPoolPermissions().filter((p) => assigned.has(p.key));
  });

  readonly availableModuleChips = computed<ModuleFilterChip[]>(() =>
    this.buildModuleChips(this.availableAll()),
  );

  readonly assignedModuleChips = computed<ModuleFilterChip[]>(() =>
    this.buildModuleChips(this.assignedAll()),
  );

  readonly filteredAvailable = computed(() =>
    this.filterPermissionList(this.availableAll(), this.availableSearch(), this.availableModule()),
  );

  readonly filteredAssigned = computed(() =>
    this.filterPermissionList(this.assignedAll(), this.assignedSearch(), this.assignedModule()),
  );

  readonly visibleAvailableCheckedCount = computed(() => {
    const checked = this.checkedAvailableSet();
    return this.filteredAvailable().filter((p) => checked.has(p.key)).length;
  });

  readonly visibleAssignedCheckedCount = computed(() => {
    const checked = this.checkedAssignedSet();
    return this.filteredAssigned().filter((p) => checked.has(p.key)).length;
  });

  readonly allVisibleAvailableChecked = computed(() => {
    const visible = this.filteredAvailable();
    return visible.length > 0 && this.visibleAvailableCheckedCount() === visible.length;
  });

  readonly someVisibleAvailableChecked = computed(() => {
    const count = this.visibleAvailableCheckedCount();
    return count > 0 && count < this.filteredAvailable().length;
  });

  readonly allVisibleAssignedChecked = computed(() => {
    const visible = this.filteredAssigned();
    return visible.length > 0 && this.visibleAssignedCheckedCount() === visible.length;
  });

  readonly someVisibleAssignedChecked = computed(() => {
    const count = this.visibleAssignedCheckedCount();
    return count > 0 && count < this.filteredAssigned().length;
  });

  // Quick-start presets generated dynamically from the live catalog
  readonly presets = computed<RolePreset[]>(() => {
    const all = this.catalogList();
    const readOnly = all.filter((p) => p.key.endsWith('.view')).map((p) => p.key);
    const full = all.map((p) => p.key);
    const list: RolePreset[] = [
      { id: 'blank', label: 'Blank', hint: 'Start empty', icon: 'file-text', keys: [] },
    ];
    if (readOnly.length > 0 && readOnly.length < full.length) {
      list.push({ id: 'readonly', label: 'Read-only', hint: 'View access only', icon: 'eye', keys: readOnly });
    }
    if (full.length > 0) {
      list.push({ id: 'full', label: 'Full access', hint: 'All grantable', icon: 'bolt', keys: full });
    }
    return list;
  });

  readonly activePresetId = computed<string | null>(() => {
    const current = this.assignedKeySet();
    const match = this.presets().find(
      (preset) => preset.keys.length === current.size && preset.keys.every((k) => current.has(k)),
    );
    return match?.id ?? null;
  });

  // Coverage & diff calculations
  readonly assignedCatalogCount = computed(() => {
    const map = this.catalogMap();
    return this.assignedKeys().filter((k) => map.has(k)).length;
  });

  readonly outsideCatalogCount = computed(() => this.assignedKeys().length - this.assignedCatalogCount());

  readonly coveragePercent = computed(() => {
    const total = this.totalPermissions();
    if (!total) return 0;
    return Math.round((this.assignedCatalogCount() / total) * 100);
  });

  readonly detailsChanged = computed(() => {
    if (this.mode() !== 'edit') return false;
    return (
      this.draftName().trim() !== this.originalName().trim() ||
      this.draftDescription().trim() !== this.originalDescription().trim() ||
      this.draftOrgUnitType() !== this.originalOrgUnitType()
    );
  });

  readonly dirty = computed(() => {
    if (this.mode() === 'edit') return this.detailsChanged();
    if (this.mode() === 'create') {
      return (
        this.draftName().trim() !== this.originalName().trim() ||
        this.draftDescription().trim() !== this.originalDescription().trim() ||
        this.draftOrgUnitType() !== this.originalOrgUnitType() ||
        this.assignedKeys().length !== this.originalKeys().length ||
        this.assignedKeys().some((k) => !this.originalKeySet().has(k))
      );
    }
    return false;
  });

  // KPI metrics for top summary strip
  readonly stats = computed(() => {
    const allRoles = this.roles();
    const totalRoles = allRoles.length;
    const activeRoles = allRoles.filter((r) => r.userCount > 0).length;
    const unassignedRoles = totalRoles - activeRoles;
    const totalAssignments = allRoles.reduce((sum, r) => sum + r.userCount, 0);
    const totalCatalog = this.totalPermissions();
    const map = this.catalogMap();
    const avgCoverage =
      totalRoles > 0 && totalCatalog > 0
        ? Math.round(
            (allRoles.reduce((sum, r) => sum + r.permissionKeys.filter((k) => map.has(k)).length / totalCatalog, 0) /
              totalRoles) *
              100,
          )
        : 0;
    return {
      totalRoles,
      activeRoles,
      unassignedRoles,
      totalAssignments,
      totalCatalog,
      moduleCount: this.modules().length,
      avgCoverage,
    };
  });

  readonly roleCounts = computed(() => {
    const all = this.roles();
    return {
      all: all.length,
      active: all.filter((r) => r.userCount > 0).length,
      unassigned: all.filter((r) => r.userCount === 0).length,
    };
  });

  readonly availableRoleTypes = computed(() => {
    const present = new Set(this.roles().map((r) => r.orgUnitType));
    return this.unitTypes.filter((t) => present.has(t));
  });

  readonly filteredRoles = computed(() => {
    const filter = this.roleFilter();
    const typeFilter = this.roleTypeFilter();
    const term = this.roleSearch().trim().toLowerCase();
    return this.roles().filter((role) => {
      if (filter === 'active' && role.userCount === 0) return false;
      if (filter === 'unassigned' && role.userCount > 0) return false;
      if (typeFilter !== 'all' && role.orgUnitType !== typeFilter) return false;
      if (!term) return true;
      return (
        role.name.toLowerCase().includes(term) ||
        role.orgUnitType.toLowerCase().includes(term) ||
        (role.description ?? '').toLowerCase().includes(term) ||
        role.permissionKeys.some((key) => {
          const perm = this.catalogMap().get(key);
          const name = perm?.name ?? key;
          const desc = perm?.description ?? key;
          return name.toLowerCase().includes(term) || desc.toLowerCase().includes(term) || key.toLowerCase().includes(term);
        })
      );
    });
  });

  constructor() {
    this.form.controls.name.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => this.draftName.set(value));
    this.form.controls.orgUnitType.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => this.draftOrgUnitType.set(value));
    this.form.controls.description.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => this.draftDescription.set(value));
  }

  ngOnInit(): void {
    void this.load(true);
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) event.preventDefault();
  }

  // Navigation & mode switching (with unsaved-changes guard)
  requestCreate(): void {
    this.guardUnsaved(() => this.enterCreate('', '', '', [], false));
  }

  requestSelectRole(role: AdminRole): void {
    if (this.mode() === 'edit' && this.editingId() === role.id) return;
    this.guardUnsaved(() => this.enterEdit(role, true));
  }

  requestDuplicate(role: AdminRole): void {
    this.guardUnsaved(() => {
      const grantable = role.permissionKeys.filter((key) => this.catalogMap().has(key));
      const copyName = `${role.name} (copy)`.slice(0, Limits.roleName);
      this.enterCreate(copyName, role.orgUnitType, role.description ?? '', grantable, true);
      this.announce(`Duplicated “${role.name}” into a new role draft.`);
    });
  }

  requestCancel(): void {
    if (this.mode() === 'create') {
      this.guardUnsaved(() => {
        const first = this.roles()[0];
        if (first) {
          this.enterEdit(first, false);
        } else {
          this.mode.set('empty');
          this.editingId.set(null);
        }
      });
      return;
    }
    this.discardChanges();
  }

  discardChanges(): void {
    this.error.set(null);
    this.form.reset({ name: this.originalName(), orgUnitType: this.originalOrgUnitType(), description: this.originalDescription() });
    if (this.mode() === 'edit') {
      this.detailsExpanded.set(false);
    } else {
      this.assignedKeys.set([...this.originalKeys()]);
      this.clearSelections();
    }
    this.announce('Changes discarded.');
  }

  confirmDiscard(): void {
    const action = this.pendingAction();
    this.pendingAction.set(null);
    this.discardDialog()?.nativeElement.close();
    action?.run();
  }

  cancelDiscard(): void {
    this.pendingAction.set(null);
    this.discardDialog()?.nativeElement.close();
  }

  toggleDetails(): void {
    this.detailsExpanded.update((open) => !open);
    if (this.detailsExpanded()) {
      setTimeout(() => this.studio()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
    }
  }

  applyPreset(preset: RolePreset): void {
    this.assignedKeys.set([...preset.keys]);
    this.clearSelections();
    this.announce(`Applied ${preset.label} preset with ${preset.keys.length} permissions.`);
  }

  // Selection & transfer (single, multi, Shift+Click range, select-all, bulk assign/remove)
  onToggleAvailable(key: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const shift = event instanceof MouseEvent ? event.shiftKey : false;
    this.applyCheckboxSelection(
      this.filteredAvailable(),
      key,
      input.checked,
      shift,
      this.lastAvailableKey(),
      this.checkedAvailable,
      this.lastAvailableKey,
    );
  }

  onToggleAssigned(key: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const shift = event instanceof MouseEvent ? event.shiftKey : false;
    this.applyCheckboxSelection(
      this.filteredAssigned(),
      key,
      input.checked,
      shift,
      this.lastAssignedKey(),
      this.checkedAssigned,
      this.lastAssignedKey,
    );
  }

  toggleSelectAllAvailable(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const visibleKeys = this.filteredAvailable().map((p) => p.key);
    const checked = event.target.checked;
    this.checkedAvailable.update((current) => {
      const rest = current.filter((k) => !visibleKeys.includes(k));
      return checked ? [...rest, ...visibleKeys] : rest;
    });
  }

  toggleSelectAllAssigned(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const visibleKeys = this.filteredAssigned().map((p) => p.key);
    const checked = event.target.checked;
    this.checkedAssigned.update((current) => {
      const rest = current.filter((k) => !visibleKeys.includes(k));
      return checked ? [...rest, ...visibleKeys] : rest;
    });
  }

  assignSelected(): void {
    const moving = this.checkedAvailable();
    if (!moving.length || this.saving()) return;
    void this.assignKeys(moving);
  }

  assignOne(key: string): void {
    if (this.saving()) return;
    void this.assignKeys([key]);
  }

  assignAllVisible(): void {
    const keys = this.filteredAvailable().map((p) => p.key);
    if (!keys.length || this.saving()) return;
    void this.assignKeys(keys);
  }

  removeSelected(): void {
    const moving = this.checkedAssigned();
    if (!moving.length || this.saving()) return;
    void this.removeKeys(moving);
  }

  removeOne(key: string): void {
    if (this.saving()) return;
    void this.removeKeys([key]);
  }

  removeAllVisible(): void {
    const keys = this.filteredAssigned().map((p) => p.key);
    if (!keys.length || this.saving()) return;
    void this.removeKeys(keys);
  }

  clearAvailableFilters(): void {
    this.availableSearch.set('');
    this.availableModule.set('all');
  }

  clearAssignedFilters(): void {
    this.assignedSearch.set('');
    this.assignedModule.set('all');
  }

  // Role presentation helpers
  roleTone(name: string): ToneName {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) | 0;
    }
    return ROLE_TONES[Math.abs(hash) % ROLE_TONES.length];
  }

  roleCoverage(role: AdminRole): number {
    const total = this.totalPermissions();
    if (!total) return 0;
    const map = this.catalogMap();
    const matched = role.permissionKeys.filter((k) => map.has(k)).length;
    return Math.min(100, Math.round((matched / total) * 100));
  }

  roleInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return 'R';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  moduleTone(moduleKey: string): ToneName {
    switch (moduleKey) {
      case 'administration':
        return 'violet';
      case 'reports':
        return 'teal';
      case 'other':
        return 'amber';
      default:
        return 'blue';
    }
  }

  moduleIcon(moduleKey: string): IconName {
    switch (moduleKey) {
      case 'administration':
        return 'settings';
      case 'reports':
        return 'activity';
      case 'other':
        return 'info';
      default:
        return 'key';
    }
  }

  // API mutations
  async saveDetails(): Promise<void> {
    const role = this.editingRole();
    if (!role) return;
    this.error.set(null);
    this.success.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.detailsExpanded.set(true);
      setTimeout(() => this.studio()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input.invalid')?.focus());
      return;
    }

    this.savingDetails.set(true);
    try {
      const request = {
        name: this.form.controls.name.value.trim(),
        orgUnitType: this.form.controls.orgUnitType.value,
        description: this.form.controls.description.value.trim() || null,
        permissionKeys: [...role.permissionKeys],
      };
      const updated = await firstValueFrom(this.api.put<AdminRole>(`/v1/admin/roles/${role.id}`, request));
      const nextRole: AdminRole = updated ?? { ...role, name: request.name, orgUnitType: request.orgUnitType as OrgUnitType, description: request.description };
      this.applySavedRole(nextRole);
      this.detailsExpanded.set(false);
      this.success.set(`Role “${nextRole.name}” details updated.`);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update role details.'));
    } finally {
      this.savingDetails.set(false);
    }
  }

  async save(): Promise<void> {
    if (this.mode() === 'edit') {
      await this.saveDetails();
      return;
    }
    this.error.set(null);
    this.success.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.detailsExpanded.set(true);
      setTimeout(() => this.studio()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input.invalid')?.focus());
      return;
    }

    this.saving.set(true);
    try {
      const request = {
        name: this.form.controls.name.value.trim(),
        orgUnitType: this.form.controls.orgUnitType.value,
        description: this.form.controls.description.value.trim() || null,
        permissionKeys: [...this.assignedKeys()],
      };
      const created = await firstValueFrom(this.api.post<AdminRole>('/v1/admin/roles', request));
      this.success.set(`Role “${request.name}” created. Assign it to employees from the Employees page.`);
      await this.load(false, created?.id ?? null, request.name);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not save this role.'));
    } finally {
      this.saving.set(false);
    }
  }

  askDelete(role: AdminRole): void {
    this.error.set(null);
    this.success.set(null);
    this.roleToDelete.set(role);
    this.deleteDialog()?.nativeElement.showModal();
  }

  closeDelete(): void {
    this.deleteDialog()?.nativeElement.close();
  }

  async confirmDelete(): Promise<void> {
    const role = this.roleToDelete();
    if (!role) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.delete(`/v1/admin/roles/${role.id}`));
      this.closeDelete();
      const deletedEditing = this.editingId() === role.id;
      this.success.set(`Role “${role.name}” deleted.`);
      if (deletedEditing) {
        this.editingId.set(null);
        this.mode.set('empty');
      }
      await this.load(deletedEditing);
    } catch (e) {
      this.closeDelete();
      this.error.set(this.errorMessage(e, 'Could not delete this role.'));
    } finally {
      this.deleting.set(false);
    }
  }

  // Internal helpers
  private async assignKeys(keys: string[]): Promise<void> {
    const toAdd = new Set(keys);
    const nextKeys = [...new Set([...this.assignedKeys(), ...toAdd])];
    const message = `Assigned ${keys.length} ${keys.length === 1 ? 'permission' : 'permissions'}`;

    if (this.mode() === 'edit') {
      const saved = await this.persistPermissions(nextKeys, message);
      if (!saved) return;
    } else {
      this.assignedKeys.set(nextKeys);
      this.announce(`${message}.`);
    }

    this.checkedAvailable.update((current) => current.filter((k) => !toAdd.has(k)));
    this.lastAvailableKey.set(null);
  }

  private async removeKeys(keys: string[]): Promise<void> {
    const toRemove = new Set(keys);
    const nextKeys = this.assignedKeys().filter((k) => !toRemove.has(k));
    const message = `Removed ${keys.length} ${keys.length === 1 ? 'permission' : 'permissions'}`;

    if (this.mode() === 'edit') {
      const saved = await this.persistPermissions(nextKeys, message);
      if (!saved) return;
    } else {
      this.assignedKeys.set(nextKeys);
      this.announce(`${message}.`);
    }

    this.checkedAssigned.update((current) => current.filter((k) => !toRemove.has(k)));
    this.lastAssignedKey.set(null);
  }

  private async persistPermissions(nextKeys: string[], actionMessage: string): Promise<boolean> {
    const role = this.editingRole();
    if (!role) return false;
    this.error.set(null);
    this.success.set(null);
    this.saving.set(true);
    try {
      const request = {
        name: role.name,
        orgUnitType: role.orgUnitType,
        description: role.description ?? null,
        permissionKeys: nextKeys,
      };
      const updated = await firstValueFrom(this.api.put<AdminRole>(`/v1/admin/roles/${role.id}`, request));
      const nextRole: AdminRole = updated ?? { ...role, permissionKeys: nextKeys };
      this.applySavedRole(nextRole, false);
      const feedback = `${actionMessage} for “${nextRole.name}”. Affected employees get the new access on their next request.`;
      this.success.set(feedback);
      this.announce(feedback);
      return true;
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update role permissions.'));
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private applySavedRole(updated: AdminRole, resetForm = true): void {
    this.roles.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
    this.originalKeys.set([...updated.permissionKeys]);
    this.assignedKeys.set([...updated.permissionKeys]);
    if (resetForm) {
      this.originalName.set(updated.name);
      this.originalOrgUnitType.set(updated.orgUnitType);
      this.originalDescription.set(updated.description ?? '');
      this.form.reset({ name: updated.name, orgUnitType: updated.orgUnitType, description: updated.description ?? '' });
    }
  }

  private applyCheckboxSelection(
    visible: CatalogPermission[],
    key: string,
    checked: boolean,
    shiftKey: boolean,
    anchorKey: string | null,
    target: ReturnType<typeof signal<string[]>>,
    anchor: ReturnType<typeof signal<string | null>>,
  ): void {
    if (shiftKey && anchorKey) {
      const start = visible.findIndex((p) => p.key === anchorKey);
      const end = visible.findIndex((p) => p.key === key);
      if (start !== -1 && end !== -1) {
        const [from, to] = start < end ? [start, end] : [end, start];
        const rangeKeys = visible.slice(from, to + 1).map((p) => p.key);
        target.update((current) => {
          if (checked) {
            return [...new Set([...current, ...rangeKeys])];
          }
          const drop = new Set(rangeKeys);
          return current.filter((k) => !drop.has(k));
        });
        anchor.set(key);
        return;
      }
    }
    target.update((current) => (checked ? [...new Set([...current, key])] : current.filter((k) => k !== key)));
    anchor.set(key);
  }

  private enterCreate(name: string, orgUnitType: OrgUnitType | '', description: string, keys: string[], scroll: boolean): void {
    this.error.set(null);
    this.success.set(null);
    this.mode.set('create');
    this.editingId.set(null);
    this.detailsExpanded.set(true);
    this.activeTab.set('available');
    this.originalName.set('');
    this.originalOrgUnitType.set('');
    this.originalDescription.set('');
    this.originalKeys.set([]);
    this.assignedKeys.set([...keys]);
    this.form.reset({ name, orgUnitType, description });
    this.clearSelections();
    this.clearAvailableFilters();
    this.clearAssignedFilters();
    if (scroll) this.scrollToStudio();
    setTimeout(() => this.studio()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private enterEdit(role: AdminRole, scroll: boolean): void {
    this.error.set(null);
    this.mode.set('edit');
    this.editingId.set(role.id);
    this.detailsExpanded.set(false);
    this.activeTab.set('available');
    this.originalName.set(role.name);
    this.originalOrgUnitType.set(role.orgUnitType);
    this.originalDescription.set(role.description ?? '');
    this.originalKeys.set([...role.permissionKeys]);
    this.assignedKeys.set([...role.permissionKeys]);
    this.form.reset({ name: role.name, orgUnitType: role.orgUnitType, description: role.description ?? '' });
    this.clearSelections();
    this.clearAvailableFilters();
    this.clearAssignedFilters();
    if (scroll && window.innerWidth < 1080) this.scrollToStudio();
  }

  private scrollToStudio(): void {
    setTimeout(() => this.studio()?.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
  }

  private guardUnsaved(run: () => void): void {
    if (this.dirty()) {
      this.pendingAction.set({ run });
      this.discardDialog()?.nativeElement.showModal();
      return;
    }
    run();
  }

  private clearSelections(): void {
    this.checkedAvailable.set([]);
    this.checkedAssigned.set([]);
    this.lastAvailableKey.set(null);
    this.lastAssignedKey.set(null);
  }

  private buildModuleChips(list: CatalogPermission[]): ModuleFilterChip[] {
    const counts = new Map<string, { name: string; count: number; tone: ToneName }>();
    for (const item of list) {
      const entry = counts.get(item.moduleKey);
      if (entry) {
        entry.count++;
      } else {
        counts.set(item.moduleKey, { name: item.moduleName, count: 1, tone: item.tone });
      }
    }
    return [...counts.entries()].map(([key, info]) => ({ key, ...info }));
  }

  private filterPermissionList(list: CatalogPermission[], rawSearch: string, moduleKey: string): CatalogPermission[] {
    const term = rawSearch.trim().toLowerCase();
    return list.filter((p) => {
      if (moduleKey !== 'all' && p.moduleKey !== moduleKey) return false;
      if (!term) return true;
      return (
        p.name.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        p.key.toLowerCase().includes(term) ||
        p.moduleName.toLowerCase().includes(term)
      );
    });
  }

  private async load(autoSelectFirst: boolean, focusRoleId: string | null = null, fallbackName: string | null = null): Promise<void> {
    this.loading.set(true);
    try {
      const [roles, modules] = await Promise.all([
        firstValueFrom(this.api.get<AdminRole[]>('/v1/admin/roles')),
        firstValueFrom(this.api.get<PermissionModule[]>('/v1/admin/roles/permissions')),
      ]);
      this.roles.set(roles);
      this.modules.set(modules);

      const target =
        (focusRoleId ? roles.find((r) => r.id === focusRoleId) : undefined) ??
        (fallbackName ? roles.find((r) => r.name === fallbackName) : undefined) ??
        (this.editingId() ? roles.find((r) => r.id === this.editingId()) : undefined) ??
        (autoSelectFirst ? roles[0] : undefined);

      if (target) {
        this.enterEdit(target, false);
      } else if (!roles.length && this.mode() === 'empty') {
        this.enterCreate('', '', '', [], false);
      } else if (!roles.length) {
        this.mode.set('create');
      }
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load roles and permissions.'));
    } finally {
      this.loading.set(false);
    }
  }

  private announce(message: string): void {
    this.announcement.set('');
    setTimeout(() => this.announcement.set(message));
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
