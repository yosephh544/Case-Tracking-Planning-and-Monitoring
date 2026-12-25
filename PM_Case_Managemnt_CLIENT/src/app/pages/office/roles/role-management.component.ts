import { Component, ElementRef, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { AdminRole, PermissionModule } from '../../../shared/models/admin.models';
import { OrgUnitType, OrgUnitTypeOptions } from '../../../shared/models/enums';
import { IconName } from '../../../shared/components/icon/icon.component';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';

export type RoleFilter = 'all' | 'active' | 'unassigned';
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
  icon: IconName;
  keys: string[];
}

const ROLE_TONES: ToneName[] = ['violet', 'blue', 'teal', 'amber', 'rose'];

@Component({
  selector: 'app-role-management',
  standalone: false,
  templateUrl: './role-management.component.html',
  styleUrl: './role-management.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class RoleManagementComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly createDialog = viewChild<ElementRef<HTMLDialogElement>>('createDialog');
  private readonly editDialog = viewChild<ElementRef<HTMLDialogElement>>('editDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly skeletonRows = [1, 2, 3];

  // Remote data
  readonly roles = signal<AdminRole[]>([]);
  readonly modules = signal<PermissionModule[]>([]);

  // Request & feedback state
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly savingDetails = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly createError = signal<string | null>(null);
  readonly editError = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly announcement = signal('');

  // Left-pane role directory state
  readonly roleSearch = signal('');
  readonly roleFilter = signal<RoleFilter>('all');
  readonly roleTypeFilter = signal<OrgUnitType | 'all'>('all');

  // Selected role studio state (permissions persist immediately on Assign / Remove)
  readonly selectedRoleId = signal<string | null>(null);
  readonly activeTab = signal<ListTab>('available');
  readonly availableSearch = signal('');
  readonly availableModule = signal<string>('all');
  readonly assignedSearch = signal('');
  readonly assignedModule = signal<string>('all');
  readonly checkedAvailable = signal<string[]>([]);
  readonly checkedAssigned = signal<string[]>([]);
  readonly lastAvailableKey = signal<string | null>(null);
  readonly lastAssignedKey = signal<string | null>(null);

  // Create-role modal state (isolated so the background studio stays calm)
  readonly createTab = signal<ListTab>('available');
  readonly createKeys = signal<string[]>([]);
  readonly createAvailSearch = signal('');
  readonly createAvailModule = signal<string>('all');
  readonly createAssignedSearch = signal('');
  readonly createAssignedModule = signal<string>('all');
  readonly createCheckedAvail = signal<string[]>([]);
  readonly createCheckedAssigned = signal<string[]>([]);
  readonly createLastAvailKey = signal<string | null>(null);
  readonly createLastAssignedKey = signal<string | null>(null);

  readonly createForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.roleName)] }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.description)] }),
  });

  readonly editForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.roleName)] }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.description)] }),
  });

  // Catalog maps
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

  readonly selectedRole = computed<AdminRole | null>(() => {
    const id = this.selectedRoleId();
    return id ? (this.roles().find((r) => r.id === id) ?? null) : null;
  });

  readonly assignedKeys = computed<string[]>(() => this.selectedRole()?.permissionKeys ?? []);
  private readonly assignedKeySet = computed(() => new Set(this.assignedKeys()));
  readonly checkedAvailableSet = computed(() => new Set(this.checkedAvailable()));
  readonly checkedAssignedSet = computed(() => new Set(this.checkedAssigned()));

  private readonly studioPool = computed<CatalogPermission[]>(() => {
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

  readonly availableAll = computed(() => this.studioPool().filter((p) => !this.assignedKeySet().has(p.key)));
  readonly assignedAll = computed(() => this.studioPool().filter((p) => this.assignedKeySet().has(p.key)));
  readonly availableModuleChips = computed(() => this.buildModuleChips(this.availableAll()));
  readonly assignedModuleChips = computed(() => this.buildModuleChips(this.assignedAll()));
  readonly filteredAvailable = computed(() =>
    this.filterPermissionList(this.availableAll(), this.availableSearch(), this.availableModule()),
  );
  readonly filteredAssigned = computed(() =>
    this.filterPermissionList(this.assignedAll(), this.assignedSearch(), this.assignedModule()),
  );

  readonly visibleAvailableCheckedCount = computed(() =>
    this.filteredAvailable().filter((p) => this.checkedAvailableSet().has(p.key)).length,
  );
  readonly visibleAssignedCheckedCount = computed(() =>
    this.filteredAssigned().filter((p) => this.checkedAssignedSet().has(p.key)).length,
  );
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

  readonly assignedCatalogCount = computed(() => this.assignedKeys().filter((k) => this.catalogMap().has(k)).length);
  readonly outsideCatalogCount = computed(() => this.assignedKeys().length - this.assignedCatalogCount());
  readonly coveragePercent = computed(() => {
    const total = this.totalPermissions();
    return total ? Math.round((this.assignedCatalogCount() / total) * 100) : 0;
  });

  // Create-modal derived permission lists
  private readonly createKeySet = computed(() => new Set(this.createKeys()));
  readonly createCheckedAvailSet = computed(() => new Set(this.createCheckedAvail()));
  readonly createCheckedAssignedSet = computed(() => new Set(this.createCheckedAssigned()));
  readonly createAvailableAll = computed(() => this.catalogList().filter((p) => !this.createKeySet().has(p.key)));
  readonly createAssignedAll = computed(() => this.catalogList().filter((p) => this.createKeySet().has(p.key)));
  readonly createAvailModuleChips = computed(() => this.buildModuleChips(this.createAvailableAll()));
  readonly createAssignedModuleChips = computed(() => this.buildModuleChips(this.createAssignedAll()));
  readonly createFilteredAvail = computed(() =>
    this.filterPermissionList(this.createAvailableAll(), this.createAvailSearch(), this.createAvailModule()),
  );
  readonly createFilteredAssigned = computed(() =>
    this.filterPermissionList(this.createAssignedAll(), this.createAssignedSearch(), this.createAssignedModule()),
  );
  readonly createVisibleAvailCheckedCount = computed(() =>
    this.createFilteredAvail().filter((p) => this.createCheckedAvailSet().has(p.key)).length,
  );
  readonly createVisibleAssignedCheckedCount = computed(() =>
    this.createFilteredAssigned().filter((p) => this.createCheckedAssignedSet().has(p.key)).length,
  );
  readonly createAllVisibleAvailChecked = computed(() => {
    const visible = this.createFilteredAvail();
    return visible.length > 0 && this.createVisibleAvailCheckedCount() === visible.length;
  });
  readonly createSomeVisibleAvailChecked = computed(() => {
    const count = this.createVisibleAvailCheckedCount();
    return count > 0 && count < this.createFilteredAvail().length;
  });
  readonly createAllVisibleAssignedChecked = computed(() => {
    const visible = this.createFilteredAssigned();
    return visible.length > 0 && this.createVisibleAssignedCheckedCount() === visible.length;
  });
  readonly createSomeVisibleAssignedChecked = computed(() => {
    const count = this.createVisibleAssignedCheckedCount();
    return count > 0 && count < this.createFilteredAssigned().length;
  });

  // Dynamic presets for Create modal
  readonly presets = computed<RolePreset[]>(() => {
    const all = this.catalogList();
    const readOnly = all.filter((p) => p.key.endsWith('.view')).map((p) => p.key);
    const full = all.map((p) => p.key);
    const list: RolePreset[] = [{ id: 'blank', label: 'Blank', icon: 'file-text', keys: [] }];
    if (readOnly.length > 0 && readOnly.length < full.length) {
      list.push({ id: 'readonly', label: 'Read-only', icon: 'eye', keys: readOnly });
    }
    if (full.length > 0) {
      list.push({ id: 'full', label: 'Full access', icon: 'bolt', keys: full });
    }
    return list;
  });

  readonly activePresetId = computed<string | null>(() => {
    const current = this.createKeySet();
    const match = this.presets().find((preset) => preset.keys.length === current.size && preset.keys.every((k) => current.has(k)));
    return match?.id ?? null;
  });

  // KPI summary & directory filtering
  readonly stats = computed(() => {
    const allRoles = this.roles();
    const totalRoles = allRoles.length;
    const activeRoles = allRoles.filter((r) => r.userCount > 0).length;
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
          return (
            (perm?.name ?? key).toLowerCase().includes(term) ||
            (perm?.description ?? key).toLowerCase().includes(term) ||
            key.toLowerCase().includes(term)
          );
        })
      );
    });
  });

  ngOnInit(): void {
    void this.load(true);
  }

  // Selection & modals
  selectRole(role: AdminRole): void {
    if (this.selectedRoleId() === role.id) return;
    this.error.set(null);
    this.selectedRoleId.set(role.id);
    this.activeTab.set('available');
    this.clearStudioSelections();
    this.clearAvailableFilters();
    this.clearAssignedFilters();
  }

  openCreate(name = '', orgUnitType: OrgUnitType | '' = '', description = '', keys: string[] = []): void {
    this.error.set(null);
    this.createError.set(null);
    this.success.set(null);
    this.createTab.set('available');
    this.createKeys.set([...keys]);
    this.createAvailSearch.set('');
    this.createAvailModule.set('all');
    this.createAssignedSearch.set('');
    this.createAssignedModule.set('all');
    this.createCheckedAvail.set([]);
    this.createCheckedAssigned.set([]);
    this.createLastAvailKey.set(null);
    this.createLastAssignedKey.set(null);
    this.createForm.reset({ name, orgUnitType, description });
    this.createForm.markAsPristine();
    this.createForm.markAsUntouched();
    const dialog = this.createDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  closeCreate(): void {
    this.createDialog()?.nativeElement.close();
  }

  openDuplicate(role: AdminRole): void {
    const grantable = role.permissionKeys.filter((key) => this.catalogMap().has(key));
    const copyName = `${role.name} (copy)`.slice(0, Limits.roleName);
    this.openCreate(copyName, role.orgUnitType, role.description ?? '', grantable);
  }

  openEdit(role: AdminRole): void {
    this.error.set(null);
    this.editError.set(null);
    this.success.set(null);
    this.selectedRoleId.set(role.id);
    this.editForm.reset({
      name: role.name,
      orgUnitType: role.orgUnitType,
      description: role.description ?? '',
    });
    this.editForm.markAsPristine();
    this.editForm.markAsUntouched();
    const dialog = this.editDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  closeEdit(): void {
    this.editDialog()?.nativeElement.close();
  }

  applyPreset(preset: RolePreset): void {
    this.createKeys.set([...preset.keys]);
    this.createCheckedAvail.set([]);
    this.createCheckedAssigned.set([]);
    this.createLastAvailKey.set(null);
    this.createLastAssignedKey.set(null);
  }

  // Studio immediate Assign / Remove (persists immediately via PUT)
  onToggleAvailable(key: string, event: Event): void {
    this.applyCheckboxSelection(
      this.filteredAvailable(),
      key,
      event,
      this.lastAvailableKey(),
      this.checkedAvailable,
      this.lastAvailableKey,
    );
  }

  onToggleAssigned(key: string, event: Event): void {
    this.applyCheckboxSelection(
      this.filteredAssigned(),
      key,
      event,
      this.lastAssignedKey(),
      this.checkedAssigned,
      this.lastAssignedKey,
    );
  }

  toggleSelectAllAvailable(event: Event): void {
    this.toggleAllVisible(event, this.filteredAvailable(), this.checkedAvailable);
  }

  toggleSelectAllAssigned(event: Event): void {
    this.toggleAllVisible(event, this.filteredAssigned(), this.checkedAssigned);
  }

  assignSelected(): void {
    const moving = this.checkedAvailable();
    if (!moving.length || this.saving()) return;
    void this.assignStudioKeys(moving);
  }

  assignOne(key: string): void {
    if (this.saving()) return;
    void this.assignStudioKeys([key]);
  }

  assignAllVisible(): void {
    const keys = this.filteredAvailable().map((p) => p.key);
    if (!keys.length || this.saving()) return;
    void this.assignStudioKeys(keys);
  }

  removeSelected(): void {
    const moving = this.checkedAssigned();
    if (!moving.length || this.saving()) return;
    void this.removeStudioKeys(moving);
  }

  removeOne(key: string): void {
    if (this.saving()) return;
    void this.removeStudioKeys([key]);
  }

  removeAllVisible(): void {
    const keys = this.filteredAssigned().map((p) => p.key);
    if (!keys.length || this.saving()) return;
    void this.removeStudioKeys(keys);
  }

  clearAvailableFilters(): void {
    this.availableSearch.set('');
    this.availableModule.set('all');
  }

  clearAssignedFilters(): void {
    this.assignedSearch.set('');
    this.assignedModule.set('all');
  }

  // Create-modal local Assign / Remove (committed when user clicks Create role)
  onCreateToggleAvail(key: string, event: Event): void {
    this.applyCheckboxSelection(
      this.createFilteredAvail(),
      key,
      event,
      this.createLastAvailKey(),
      this.createCheckedAvail,
      this.createLastAvailKey,
    );
  }

  onCreateToggleAssigned(key: string, event: Event): void {
    this.applyCheckboxSelection(
      this.createFilteredAssigned(),
      key,
      event,
      this.createLastAssignedKey(),
      this.createCheckedAssigned,
      this.createLastAssignedKey,
    );
  }

  toggleCreateSelectAllAvail(event: Event): void {
    this.toggleAllVisible(event, this.createFilteredAvail(), this.createCheckedAvail);
  }

  toggleCreateSelectAllAssigned(event: Event): void {
    this.toggleAllVisible(event, this.createFilteredAssigned(), this.createCheckedAssigned);
  }

  createAssignKeys(keys: string[]): void {
    if (!keys.length) return;
    const toAdd = new Set(keys);
    this.createKeys.update((curr) => [...new Set([...curr, ...toAdd])]);
    this.createCheckedAvail.update((curr) => curr.filter((k) => !toAdd.has(k)));
    this.createLastAvailKey.set(null);
  }

  createAssignSelected(): void {
    this.createAssignKeys(this.createCheckedAvail());
  }

  createAssignAllVisible(): void {
    this.createAssignKeys(this.createFilteredAvail().map((p) => p.key));
  }

  createRemoveKeys(keys: string[]): void {
    if (!keys.length) return;
    const toRemove = new Set(keys);
    this.createKeys.update((curr) => curr.filter((k) => !toRemove.has(k)));
    this.createCheckedAssigned.update((curr) => curr.filter((k) => !toRemove.has(k)));
    this.createLastAssignedKey.set(null);
  }

  createRemoveSelected(): void {
    this.createRemoveKeys(this.createCheckedAssigned());
  }

  createRemoveAllVisible(): void {
    this.createRemoveKeys(this.createFilteredAssigned().map((p) => p.key));
  }

  clearCreateAvailFilters(): void {
    this.createAvailSearch.set('');
    this.createAvailModule.set('all');
  }

  clearCreateAssignedFilters(): void {
    this.createAssignedSearch.set('');
    this.createAssignedModule.set('all');
  }

  // API mutations
  async submitCreate(): Promise<void> {
    this.createError.set(null);
    this.createForm.markAllAsTouched();
    if (this.createForm.invalid) {
      setTimeout(() => this.createDialog()?.nativeElement.querySelector<HTMLElement>('.invalid')?.focus());
      return;
    }

    this.creating.set(true);
    try {
      const request = {
        name: this.createForm.controls.name.value.trim(),
        orgUnitType: this.createForm.controls.orgUnitType.value,
        description: this.createForm.controls.description.value.trim() || null,
        permissionKeys: [...this.createKeys()],
      };
      const created = await firstValueFrom(this.api.post<AdminRole>('/v1/admin/roles', request));
      this.closeCreate();
      this.success.set(`Role “${request.name}” created.`);
      await this.load(false, created?.id ?? null, request.name);
    } catch (e) {
      this.createError.set(this.errorMessage(e, 'Could not create this role.'));
    } finally {
      this.creating.set(false);
    }
  }

  async submitEdit(): Promise<void> {
    const role = this.selectedRole();
    if (!role) return;
    this.editError.set(null);
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid) {
      setTimeout(() => this.editDialog()?.nativeElement.querySelector<HTMLElement>('.invalid')?.focus());
      return;
    }

    this.savingDetails.set(true);
    try {
      const request = {
        name: this.editForm.controls.name.value.trim(),
        orgUnitType: this.editForm.controls.orgUnitType.value,
        description: this.editForm.controls.description.value.trim() || null,
        permissionKeys: [...role.permissionKeys],
      };
      const updated = await firstValueFrom(this.api.put<AdminRole>(`/v1/admin/roles/${role.id}`, request));
      const nextRole: AdminRole = updated ?? {
        ...role,
        name: request.name,
        orgUnitType: request.orgUnitType as OrgUnitType,
        description: request.description,
      };
      this.roles.update((list) => list.map((r) => (r.id === nextRole.id ? nextRole : r)));
      this.closeEdit();
      this.success.set(`Updated “${nextRole.name}”.`);
    } catch (e) {
      this.editError.set(this.errorMessage(e, 'Could not update role details.'));
    } finally {
      this.savingDetails.set(false);
    }
  }

  async askDelete(role: AdminRole): Promise<void> {
    this.error.set(null);
    this.success.set(null);

    if (role.userCount) {
      const n = role.userCount;
      const goToEmployees = await this.confirm.blocked({
        title: `“${role.name}” is still in use`,
        text: `Assigned to ${n} ${n === 1 ? 'employee' : 'employees'}. Remove it on the Employees page first.`,
        actionText: 'Employees',
      });
      if (goToEmployees) await this.router.navigateByUrl('/office/users');
      return;
    }

    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${role.name}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/roles/${role.id}`)),
      errorMessage: e => this.errorMessage(e, 'Could not delete this role.'),
    });
    if (!deleted) return;
    const deletedSelected = this.selectedRoleId() === role.id;
    this.success.set(`Role “${role.name}” deleted.`);
    if (deletedSelected) this.selectedRoleId.set(null);
    await this.load(deletedSelected);
  }

  // Presentation helpers
  roleTone(name: string): ToneName {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
    return ROLE_TONES[Math.abs(hash) % ROLE_TONES.length];
  }

  roleCoverage(role: AdminRole): number {
    const total = this.totalPermissions();
    if (!total) return 0;
    const map = this.catalogMap();
    return Math.min(100, Math.round((role.permissionKeys.filter((k) => map.has(k)).length / total) * 100));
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

  // Internal helpers
  private async assignStudioKeys(keys: string[]): Promise<void> {
    const toAdd = new Set(keys);
    const nextKeys = [...new Set([...this.assignedKeys(), ...toAdd])];
    const ok = await this.persistPermissions(nextKeys, `Assigned ${keys.length} ${keys.length === 1 ? 'permission' : 'permissions'}`);
    if (!ok) return;
    this.checkedAvailable.update((curr) => curr.filter((k) => !toAdd.has(k)));
    this.lastAvailableKey.set(null);
  }

  private async removeStudioKeys(keys: string[]): Promise<void> {
    const toRemove = new Set(keys);
    const nextKeys = this.assignedKeys().filter((k) => !toRemove.has(k));
    const ok = await this.persistPermissions(nextKeys, `Removed ${keys.length} ${keys.length === 1 ? 'permission' : 'permissions'}`);
    if (!ok) return;
    this.checkedAssigned.update((curr) => curr.filter((k) => !toRemove.has(k)));
    this.lastAssignedKey.set(null);
  }

  private async persistPermissions(nextKeys: string[], actionMessage: string): Promise<boolean> {
    const role = this.selectedRole();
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
      this.roles.update((list) => list.map((r) => (r.id === nextRole.id ? nextRole : r)));
      const msg = `${actionMessage} for “${nextRole.name}”.`;
      this.success.set(msg);
      this.announce(msg);
      return true;
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update role permissions.'));
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private applyCheckboxSelection(
    visible: CatalogPermission[],
    key: string,
    event: Event,
    anchorKey: string | null,
    target: ReturnType<typeof signal<string[]>>,
    anchor: ReturnType<typeof signal<string | null>>,
  ): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const checked = event.target.checked;
    const shiftKey = event instanceof MouseEvent ? event.shiftKey : false;
    if (shiftKey && anchorKey) {
      const start = visible.findIndex((p) => p.key === anchorKey);
      const end = visible.findIndex((p) => p.key === key);
      if (start !== -1 && end !== -1) {
        const [from, to] = start < end ? [start, end] : [end, start];
        const rangeKeys = visible.slice(from, to + 1).map((p) => p.key);
        target.update((current) => {
          if (checked) return [...new Set([...current, ...rangeKeys])];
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

  private toggleAllVisible(event: Event, visible: CatalogPermission[], target: ReturnType<typeof signal<string[]>>): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const visibleKeys = visible.map((p) => p.key);
    const checked = event.target.checked;
    target.update((current) => {
      const rest = current.filter((k) => !visibleKeys.includes(k));
      return checked ? [...rest, ...visibleKeys] : rest;
    });
  }

  private clearStudioSelections(): void {
    this.checkedAvailable.set([]);
    this.checkedAssigned.set([]);
    this.lastAvailableKey.set(null);
    this.lastAssignedKey.set(null);
  }

  private buildModuleChips(list: CatalogPermission[]): ModuleFilterChip[] {
    const counts = new Map<string, { name: string; count: number; tone: ToneName }>();
    for (const item of list) {
      const entry = counts.get(item.moduleKey);
      if (entry) entry.count++;
      else counts.set(item.moduleKey, { name: item.moduleName, count: 1, tone: item.tone });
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
        (this.selectedRoleId() ? roles.find((r) => r.id === this.selectedRoleId()) : undefined) ??
        (autoSelectFirst ? roles[0] : undefined);

      this.selectedRoleId.set(target?.id ?? null);
      this.clearStudioSelections();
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
