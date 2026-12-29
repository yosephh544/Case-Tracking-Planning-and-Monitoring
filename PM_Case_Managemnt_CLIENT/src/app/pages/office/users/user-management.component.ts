import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { hashPassword } from '../../../auth/hash';
import { Examples, Limits, PageSizes, Patterns } from '../../../shared/limits';
import { ApiError, PagedResult } from '../../../shared/models/api-response';
import { UserListItem } from '../../../shared/models/auth.models';
import { AdminRole, AdminUser, OrganizationUnit, Position, StaffAreaOption } from '../../../shared/models/admin.models';
import { OrgUnitType, Permissions, UserStatus } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { groupUnitsByParent } from '../../../shared/utils/org-tree';
import { ethiopianMobile, normalizeEthiopianMobile } from '../../../shared/validators';

// Easy to read aloud or copy by hand: no 0/O, 1/l/I.
const PASSWORD_SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%*?'];

/** A random temporary password with upper and lower case letters, digits and a symbol. */
export function generateTemporaryPassword(length = 12): string {
  const all = PASSWORD_SETS.join('');
  const random = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max;
  const chars = PASSWORD_SETS.map((set) => set[random(set.length)]);
  while (chars.length < length) chars.push(all[random(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

interface DirectoryFilters {
  page: number;
  search: string;
  orgUnitId: string;
  status: UserStatus | '';
}

@Component({
  selector: 'app-user-management',
  standalone: false,
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.css',
})
export class UserManagementComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');
  private readonly resetDialog = viewChild<ElementRef<HTMLDialogElement>>('resetDialog');

  readonly canManageUsers = this.auth.hasPermission(Permissions.UserManage);
  readonly userStatus = UserStatus;
  readonly statuses = [UserStatus.Active, UserStatus.Inactive, UserStatus.Locked];
  readonly limits = Limits;
  readonly examples = Examples;
  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly filters = signal<DirectoryFilters>({ page: 1, search: '', orgUnitId: '', status: '' });
  readonly filtered = computed(() => {
    const f = this.filters();
    return !!(f.search || f.orgUnitId || f.status);
  });
  readonly result = signal<PagedResult<UserListItem> | null>(null);
  readonly roles = signal<Pick<AdminRole, 'id' | 'name' | 'orgUnitType'>[]>([]);
  readonly units = signal<OrganizationUnit[]>([]);
  readonly areas = signal<StaffAreaOption[]>([]);
  readonly positions = signal<Position[]>([]);
  readonly openMenuId = signal<string | null>(null);

  // Units listed under their parent unit.
  readonly unitGroups = computed(() =>
    groupUnitsByParent(this.units().map((u) => ({ id: u.id, name: u.name, unitType: u.unitType, parentName: u.parentUnitName }))),
  );

  readonly selectedOrgUnitId = signal('');
  readonly selectedOrgUnit = computed(() => this.units().find((unit) => unit.id === this.selectedOrgUnitId()) ?? null);
  readonly selectedIsBranch = computed(() => this.selectedOrgUnit()?.unitType === OrgUnitType.Branch);
  // Only areas served by the selected unit or one below it fit this employee's branch.
  readonly areaOptions = computed(() => {
    const unit = this.selectedOrgUnit();
    if (!unit) return this.areas();
    return this.areas().filter((area) => {
      if (!area.orgUnitId) return false;
      const serving = this.units().find((u) => u.id === area.orgUnitId);
      return serving ? serving.id === unit.id || serving.path.startsWith(unit.path) : false;
    });
  });
  readonly compatibleRoles = computed(() => {
    const unit = this.selectedOrgUnit();
    return unit ? this.roles().filter((role) => role.orgUnitType === unit.unitType) : [];
  });
  // Positions of the unit's type; an inactive one only while the employee still holds it.
  private readonly heldPositionId = signal<string | null>(null);
  readonly compatiblePositions = computed(() => {
    const unit = this.selectedOrgUnit();
    const held = this.heldPositionId();
    return unit ? this.positions().filter((p) => p.unitType === unit.unitType && (p.isActive || p.id === held)) : [];
  });
  readonly selectedRoles = signal<string[]>([]);
  readonly rolesTouched = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly editingSelf = computed(() => this.editingId() === this.auth.user()?.id);
  readonly loading = signal(false);
  readonly loadingOptions = signal(false);
  readonly loadingEmployee = signal(false);
  readonly saving = signal(false);
  readonly copied = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly resetting = signal<UserListItem | null>(null);
  readonly resetPassword = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(Limits.passwordMin), Validators.maxLength(Limits.passwordMax)],
  });

  readonly form = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(Limits.username), Validators.pattern(Patterns.username)],
    }),
    fullName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [ethiopianMobile] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(Limits.email)] }),
    password: new FormControl('', { nonNullable: true }),
    orgUnitId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    serviceAreaId: new FormControl('', { nonNullable: true }),
    positionId: new FormControl('', { nonNullable: true }),
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // A new unit keeps only the roles and position that fit its type.
    this.form.controls.orgUnitId.valueChanges.pipe(takeUntilDestroyed()).subscribe((unitId) => {
      this.selectedOrgUnitId.set(unitId);
      const unit = this.units().find((u) => u.id === unitId);
      const area = this.form.controls.serviceAreaId;
      area.setValidators(unit?.unitType === OrgUnitType.Branch ? [Validators.required] : null);
      area.updateValueAndValidity({ onlySelf: true });
      if (unit?.unitType !== OrgUnitType.Branch) area.setValue('');
      else if (area.value && !this.areaOptions().some((option) => option.id === area.value)) area.setValue('');
      const unitType = unit?.unitType;
      if (!unitType) return;
      const allowed = new Set(this.roles().filter((r) => r.orgUnitType === unitType).map((r) => r.id));
      this.selectedRoles.update((ids) => ids.filter((id) => allowed.has(id)));
      const position = this.positions().find((p) => p.id === this.form.controls.positionId.value);
      if (position && position.unitType !== unitType) this.form.controls.positionId.setValue('');
    });
  }

  ngOnInit(): void {
    void this.load();
    if (this.canManageUsers) void this.loadOptions();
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

  // ---- Directory ----

  searchAsYouType(term: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.setFilter({ search: term.trim() }), 300);
  }

  setFilter(change: Partial<Omit<DirectoryFilters, 'page'>>): void {
    this.filters.update((f) => ({ ...f, ...change, page: 1 }));
    void this.load();
  }

  clearFilters(search: HTMLInputElement): void {
    search.value = '';
    clearTimeout(this.searchTimer);
    this.filters.set({ page: 1, search: '', orgUnitId: '', status: '' });
    void this.load();
  }

  goTo(page: number): void {
    this.filters.update((f) => ({ ...f, page }));
    void this.load();
  }

  // ---- Add / edit ----

  openCreate(): void {
    this.resetMessages();
    this.editingId.set(null);
    this.heldPositionId.set(null);
    this.form.controls.orgUnitId.enable();
    this.form.controls.password.setValidators([Validators.required, Validators.minLength(Limits.passwordMin), Validators.maxLength(Limits.passwordMax)]);
    this.selectedRoles.set([]);
    this.rolesTouched.set(false);
    const defaultUnitId = this.units().length === 1 ? this.units()[0].id : '';
    this.form.reset({
      username: '',
      fullName: '',
      phoneNumber: '',
      email: '',
      password: generateTemporaryPassword(),
      orgUnitId: defaultUnitId,
      serviceAreaId: '',
      positionId: '',
    });
    this.selectedOrgUnitId.set(defaultUnitId);
    const defaultUnit = this.units().find((u) => u.id === defaultUnitId);
    this.form.controls.serviceAreaId.setValidators(defaultUnit?.unitType === OrgUnitType.Branch ? [Validators.required] : null);
    this.form.controls.serviceAreaId.updateValueAndValidity();
    this.openDialog(this.editorDialog());
  }

  async openEdit(user: UserListItem): Promise<void> {
    this.resetMessages();
    this.editingId.set(user.id);
    this.form.controls.password.clearValidators();
    this.selectedRoles.set([]);
    this.rolesTouched.set(false);
    this.form.reset({ username: user.username, fullName: user.fullName, phoneNumber: '', email: '', password: '', orgUnitId: '', serviceAreaId: '', positionId: '' });
    this.selectedOrgUnitId.set('');
    this.loadingEmployee.set(true);
    this.openDialog(this.editorDialog());
    try {
      const details = await firstValueFrom(this.api.get<AdminUser>(`/v1/users/${user.id}`));
      this.heldPositionId.set(details.positionId);
      this.form.reset({
        username: details.username,
        fullName: details.fullName,
        phoneNumber: details.phoneNumber ?? '',
        email: details.email ?? '',
        password: '',
        orgUnitId: details.orgUnitId,
        serviceAreaId: details.serviceAreaId ?? '',
        positionId: details.positionId ?? '',
      });
      const unit = this.units().find((u) => u.id === details.orgUnitId);
      this.form.controls.serviceAreaId.setValidators(unit?.unitType === OrgUnitType.Branch ? [Validators.required] : null);
      this.form.controls.serviceAreaId.updateValueAndValidity();
      this.selectedOrgUnitId.set(details.orgUnitId);
      if (this.editingSelf()) {
        this.form.controls.orgUnitId.disable();
        this.form.controls.serviceAreaId.disable();
      } else {
        this.form.controls.orgUnitId.enable();
        this.form.controls.serviceAreaId.enable();
      }
      this.selectedRoles.set(details.roles.map((role) => role.id));
    } catch (e) {
      this.closeEditor();
      this.error.set(this.errorMessage(e, 'Could not load this employee.'));
    } finally {
      this.loadingEmployee.set(false);
    }
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  onRoleChanged(id: string, event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const checked = event.target.checked;
    this.rolesTouched.set(true);
    this.selectedRoles.update((ids) => (checked ? [...ids, id] : ids.filter((roleId) => roleId !== id)));
  }

  regenerate(control: FormControl<string>): void {
    control.setValue(generateTemporaryPassword());
    control.markAsTouched();
    this.copied.set(false);
  }

  async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1500);
    } catch {
      // Clipboard blocked (e.g. insecure context): the password is still visible to copy by hand.
    }
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    this.rolesTouched.set(true);
    if (this.form.invalid || !this.selectedRoles().length || this.saving() || this.loadingEmployee()) return;

    const v = this.form.getRawValue();
    const details = {
      fullName: v.fullName.trim(),
      phoneNumber: v.phoneNumber ? normalizeEthiopianMobile(v.phoneNumber) : null,
      email: v.email.trim() || null,
      orgUnitId: v.orgUnitId,
      serviceAreaId: v.serviceAreaId || null,
      positionId: v.positionId || null,
      roleIds: this.selectedRoles(),
    };
    this.saving.set(true);
    try {
      if (this.editingId()) {
        await firstValueFrom(this.api.put(`/v1/users/${this.editingId()}`, details));
        this.success.set(`Updated ${details.fullName}.`);
      } else {
        const passwordHash = await hashPassword(v.password);
        await firstValueFrom(this.api.post('/v1/users', { ...details, username: v.username.trim(), passwordHash }));
        this.success.set(`Created ${details.fullName}'s account. They must change the temporary password at first sign-in.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this employee.'));
    } finally {
      this.saving.set(false);
    }
  }

  // ---- Row actions ----

  async setStatus(user: UserListItem, status: UserStatus): Promise<void> {
    this.resetMessages();
    const text: Record<UserStatus, { title: string; text?: string; confirm: string; done: string }> = {
      [UserStatus.Active]: {
        title: `${user.status === UserStatus.Locked ? 'Unlock' : 'Activate'} ${user.fullName}?`,
        confirm: user.status === UserStatus.Locked ? 'Unlock' : 'Activate',
        done: `${user.fullName} can sign in again.`,
      },
      [UserStatus.Inactive]: {
        title: `Deactivate ${user.fullName}?`,
        text: 'They are signed out and can no longer sign in.',
        confirm: 'Deactivate',
        done: `Deactivated ${user.fullName}.`,
      },
      [UserStatus.Locked]: {
        title: `Lock ${user.fullName}?`,
        text: 'They are signed out at once and cannot sign in until unlocked.',
        confirm: 'Lock',
        done: `Locked ${user.fullName}.`,
      },
    };
    const t = text[status];
    const done = await this.confirm.confirmAction({
      title: t.title,
      text: t.text,
      confirmText: t.confirm,
      tone: status === UserStatus.Active ? 'primary' : 'danger',
      action: () => firstValueFrom(this.api.patch(`/v1/users/${user.id}/status`, { status })),
      errorMessage: (e) => this.errorMessage(e, 'Could not update this account.'),
    });
    if (!done) return;
    this.success.set(t.done);
    await this.load();
  }

  // Clears a lockout caused by repeated failed sign-ins.
  async unlock(user: UserListItem): Promise<void> {
    this.resetMessages();
    try {
      await firstValueFrom(this.api.post(`/v1/users/${user.id}/unlock`));
      this.success.set(`${user.fullName} can sign in again.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not unlock this account.'));
    }
  }

  openReset(user: UserListItem): void {
    this.resetMessages();
    this.resetPassword.reset(generateTemporaryPassword());
    this.resetting.set(user);
    this.openDialog(this.resetDialog());
  }

  closeReset(): void {
    this.resetDialog()?.nativeElement.close();
  }

  // The admin hands the temporary password over; the employee must replace it at next sign-in.
  async confirmReset(): Promise<void> {
    const user = this.resetting();
    this.dialogError.set(null);
    this.resetPassword.markAsTouched();
    if (!user || this.resetPassword.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const passwordHash = await hashPassword(this.resetPassword.value);
      await firstValueFrom(this.api.post(`/v1/users/${user.id}/reset-password`, { passwordHash }));
      this.closeReset();
      this.success.set(`${user.fullName}'s password was reset. They must choose a new one at next sign-in.`);
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not reset this password.'));
    } finally {
      this.saving.set(false);
    }
  }

  passwordError(control: FormControl<string>): string | null {
    if (!control.touched || control.valid) return null;
    return control.hasError('required') ? 'Enter a temporary password.' : `Use ${Limits.passwordMin} to ${Limits.passwordMax} characters.`;
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part[0]).join('') || '?').toUpperCase();
  }

  private resetMessages(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.copied.set(false);
  }

  private openDialog(ref: ElementRef<HTMLDialogElement> | undefined): void {
    const dialog = ref?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('input:not([readonly])')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      const f = this.filters();
      const page = await firstValueFrom(
        this.api.getPaged<UserListItem>('/v1/users', {
          page: f.page,
          pageSize: PageSizes.users,
          search: f.search,
          orgUnitId: f.orgUnitId,
          status: f.status,
        }),
      );
      this.result.set(page);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load employees.'));
    } finally {
      this.loading.set(false);
    }
  }

  private async loadOptions(): Promise<void> {
    this.loadingOptions.set(true);
    try {
      const [roles, units, positions, areas] = await Promise.all([
        firstValueFrom(this.api.get<Pick<AdminRole, 'id' | 'name' | 'orgUnitType'>[]>('/v1/users/assignable-roles')),
        firstValueFrom(this.api.get<OrganizationUnit[]>('/v1/users/assignable-org-units')),
        firstValueFrom(this.api.get<Position[]>('/v1/admin/positions')),
        firstValueFrom(this.api.get<StaffAreaOption[]>('/v1/users/assignable-service-areas')),
      ]);
      this.roles.set(roles);
      this.units.set(units);
      this.positions.set(positions);
      this.areas.set(areas);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load units, roles, positions and service areas.'));
    } finally {
      this.loadingOptions.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
