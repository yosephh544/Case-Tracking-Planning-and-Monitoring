import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { AdminRole, PermissionOption } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

@Component({
  selector: 'app-role-management',
  standalone: false,
  templateUrl: './role-management.component.html',
  styleUrl: './role-management.component.css',
})
export class RoleManagementComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3, 4];
  readonly roles = signal<AdminRole[]>([]);
  readonly permissionOptions = signal<PermissionOption[]>([]);
  readonly selectedPermissions = signal<string[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly formOpen = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.roleName)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(Limits.description)] }),
  });

  ngOnInit(): void {
    void this.load();
  }

  openCreate(): void {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(null);
    this.selectedPermissions.set([]);
    this.form.reset({ name: '', description: '' });
    this.formOpen.set(true);
  }

  openEdit(role: AdminRole): void {
    this.error.set(null);
    this.success.set(null);
    this.editingId.set(role.id);
    this.selectedPermissions.set([...role.permissionKeys]);
    this.form.reset({ name: role.name, description: role.description ?? '' });
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
  }

  onPermissionChanged(key: string, event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    const checked = event.target.checked;
    this.selectedPermissions.update((keys) =>
      checked ? [...keys, key] : keys.filter((permission) => permission !== key),
    );
  }

  permissionDescription(key: string): string {
    return this.permissionOptions().find((permission) => permission.key === key)?.description ?? key;
  }

  async save(): Promise<void> {
    this.error.set(null);
    this.success.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.saving.set(true);
    try {
      const request = {
        name: this.form.controls.name.value.trim(),
        description: this.form.controls.description.value.trim() || null,
        permissionKeys: this.selectedPermissions(),
      };
      if (this.editingId()) {
        await firstValueFrom(this.api.put(`/v1/admin/roles/${this.editingId()}`, request));
        this.success.set('Role updated.');
      } else {
        await firstValueFrom(this.api.post('/v1/admin/roles', request));
        this.success.set('Role created.');
      }
      this.formOpen.set(false);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not save this role.'));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [roles, permissions] = await Promise.all([
        firstValueFrom(this.api.get<AdminRole[]>('/v1/admin/roles')),
        firstValueFrom(this.api.get<PermissionOption[]>('/v1/admin/roles/permissions')),
      ]);
      this.roles.set(roles);
      this.permissionOptions.set(permissions);
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load roles and permissions.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
