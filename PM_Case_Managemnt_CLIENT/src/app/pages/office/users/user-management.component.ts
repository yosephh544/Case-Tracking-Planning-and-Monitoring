import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { hashPassword } from '../../../auth/hash';
import { Limits, PageSizes, Patterns } from '../../../shared/limits';
import { ApiError, PagedRequest, PagedResult } from '../../../shared/models/api-response';
import { UserListItem } from '../../../shared/models/auth.models';
import { AdminRole, AdminUser, OrganizationUnit } from '../../../shared/models/admin.models';
import { Permissions, UserStatus } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';

@Component({
  selector: 'app-user-management',
  standalone: false,
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.css',
})
export class UserManagementComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly canManageUsers = this.auth.hasPermission(Permissions.UserManage);
  readonly userStatus = UserStatus;
  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3, 4, 5];
  readonly request = signal<PagedRequest>({ page: 1, pageSize: PageSizes.users, search: '' });
  readonly result = signal<PagedResult<UserListItem> | null>(null);
  readonly roles = signal<Pick<AdminRole, 'id' | 'name' | 'orgUnitType'>[]>([]);
  readonly units = signal<OrganizationUnit[]>([]);
  readonly selectedOrgUnitId = signal('');
  readonly selectedOrgUnit = computed(() => this.units().find((unit) => unit.id === this.selectedOrgUnitId()) ?? null);
  readonly compatibleRoles = computed(() => {
    const unit = this.selectedOrgUnit();
    return unit ? this.roles().filter((role) => role.orgUnitType === unit.unitType) : [];
  });
  readonly selectedRoles = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly editingSelf = computed(() => this.editingId() === this.auth.user()?.id);
  readonly formOpen = signal(false);
  readonly loading = signal(false);
  readonly loadingOptions = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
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
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(Limits.email)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.minLength(Limits.passwordMin), Validators.maxLength(Limits.passwordMax)] }),
    orgUnitId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    this.form.controls.orgUnitId.valueChanges.pipe(takeUntilDestroyed()).subscribe((unitId) => {
      this.selectedOrgUnitId.set(unitId);
      const unitType = this.units().find((unit) => unit.id === unitId)?.unitType;
      if (unitType) {
        const allowed = new Set(this.roles().filter((r) => r.orgUnitType === unitType).map((r) => r.id));
        this.selectedRoles.update((ids) => ids.filter((id) => allowed.has(id)));
      }
    });
  }

  ngOnInit(): void {
    void this.load();
    if (this.canManageUsers) void this.loadOptions();
  }

  search(term: string): void {
    this.request.update((request) => ({ ...request, search: term.trim(), page: 1 }));
    void this.load();
  }

  goTo(page: number): void {
    this.request.update((request) => ({ ...request, page }));
    void this.load();
  }

  openCreate(): void {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(null);
    this.form.controls.orgUnitId.enable();
    this.selectedRoles.set([]);
    const defaultUnitId = this.units()[0]?.id ?? '';
    this.form.reset({ username: '', fullName: '', email: '', password: '', orgUnitId: defaultUnitId });
    this.selectedOrgUnitId.set(defaultUnitId);
    this.formOpen.set(true);
  }

  async openEdit(user: UserListItem): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(user.id);
    this.selectedRoles.set([]);
    this.formOpen.set(true);
    try {
      const details = await firstValueFrom(this.api.get<AdminUser>(`/v1/users/${user.id}`));
      this.form.reset({
        username: details.username,
        fullName: details.fullName,
        email: details.email ?? '',
        password: '',
        orgUnitId: details.orgUnitId,
      });
      this.selectedOrgUnitId.set(details.orgUnitId);
      if (this.editingSelf()) this.form.controls.orgUnitId.disable();
      else this.form.controls.orgUnitId.enable();
      this.selectedRoles.set(details.roles.map((role) => role.id));
    } catch (e) {
      this.formOpen.set(false);
      this.error.set(this.errorMessage(e, 'Could not load this employee.'));
    }
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.error.set(null);
  }

  toggleRole(id: string, checked: boolean): void {
    this.selectedRoles.update((ids) => (checked ? [...ids, id] : ids.filter((roleId) => roleId !== id)));
  }

  onRoleChanged(id: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) this.toggleRole(id, event.target.checked);
  }

  async save(): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.selectedRoles().length === 0 || (!this.editingId() && !this.form.controls.password.value)) {
      if (this.selectedRoles().length === 0) this.error.set('Select at least one role for this employee.');
      else if (!this.editingId() && !this.form.controls.password.value) this.error.set('Enter a temporary password.');
      return;
    }

    const values = this.form.getRawValue();
    this.saving.set(true);
    try {
      if (this.editingId()) {
        await firstValueFrom(
          this.api.put(`/v1/users/${this.editingId()}`, {
            fullName: values.fullName,
            email: values.email || null,
            orgUnitId: values.orgUnitId,
            roleIds: this.selectedRoles(),
          }),
        );
        this.success.set('Employee details updated.');
      } else {
        const passwordHash = await hashPassword(values.password);
        await firstValueFrom(
          this.api.post('/v1/users', {
            username: values.username.trim(),
            fullName: values.fullName,
            email: values.email || null,
            passwordHash,
            orgUnitId: values.orgUnitId,
            roleIds: this.selectedRoles(),
          }),
        );
        this.success.set('Employee account created.');
      }
      this.formOpen.set(false);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not save this employee.'));
    } finally {
      this.saving.set(false);
    }
  }

  async setStatus(user: UserListItem, status: UserStatus): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    try {
      await firstValueFrom(this.api.patch(`/v1/users/${user.id}/status`, { status }));
      this.success.set(`${user.fullName}'s status is now ${status.toLowerCase()}.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update this account status.'));
    }
  }

  openReset(user: UserListItem): void {
    this.error.set(null);
    this.success.set(null);
    this.resetPassword.reset('');
    this.resetting.set(user);
  }

  // The admin hands the temporary password over; the employee must replace it at next sign-in.
  async confirmReset(): Promise<void> {
    const user = this.resetting();
    this.resetPassword.markAsTouched();
    if (!user || this.resetPassword.invalid) return;
    this.saving.set(true);
    try {
      const passwordHash = await hashPassword(this.resetPassword.value);
      await firstValueFrom(this.api.post(`/v1/users/${user.id}/reset-password`, { passwordHash }));
      this.resetting.set(null);
      this.success.set(`${user.fullName}'s password was reset. They must choose a new one at next sign-in.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not reset this password.'));
    } finally {
      this.saving.set(false);
    }
  }

  // Clears a lockout caused by repeated failed sign-ins.
  async unlock(user: UserListItem): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    try {
      await firstValueFrom(this.api.post(`/v1/users/${user.id}/unlock`));
      this.success.set(`${user.fullName} can sign in again.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not unlock this account.'));
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await firstValueFrom(
        this.api.getPaged<UserListItem>('/v1/users', { ...this.request() }),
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
      const [roles, units] = await Promise.all([
        firstValueFrom(this.api.get<Pick<AdminRole, 'id' | 'name' | 'orgUnitType'>[]>('/v1/users/assignable-roles')),
        firstValueFrom(this.api.get<OrganizationUnit[]>('/v1/users/assignable-org-units')),
      ]);
      this.roles.set(roles);
      this.units.set(units);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load role and organization options.'));
    } finally {
      this.loadingOptions.set(false);
    }
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part[0]).join('') || '?').toUpperCase();
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
