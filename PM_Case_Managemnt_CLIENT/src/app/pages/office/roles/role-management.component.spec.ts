import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminRole, PermissionModule } from '../../../shared/models/admin.models';
import { OrgUnitType } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { OfficeAdminModule } from '../office-admin.module';
import { RoleManagementComponent } from './role-management.component';

const MOCK_MODULES: PermissionModule[] = [
  {
    key: 'administration',
    name: 'Administration',
    permissions: [
      { key: 'user.view', name: 'View employees', description: 'View employee accounts' },
      { key: 'user.manage', name: 'Manage employees', description: 'Create and manage employee accounts' },
      { key: 'role.manage', name: 'Manage roles', description: 'Manage roles and permissions' },
      { key: 'audit.view', name: 'View audit log', description: 'View the audit log' },
    ],
  },
  {
    key: 'reports',
    name: 'Reports',
    permissions: [{ key: 'report.view', name: 'View performance reports', description: 'View organization performance reports' }],
  },
];

const MOCK_ROLES: AdminRole[] = [
  {
    id: 'r1',
    name: 'System Administrator',
    description: null,
    orgUnitType: OrgUnitType.Organization,
    permissionKeys: ['user.view', 'case.legacy'],
    userCount: 1,
  },
  {
    id: 'r2',
    name: 'Auditor',
    description: 'Read-only access',
    orgUnitType: OrgUnitType.Department,
    permissionKeys: ['audit.view', 'report.view'],
    userCount: 0,
  },
];

describe('RoleManagementComponent', () => {
  beforeEach(() => {
    // jsdom lacks native showModal / close implementations on HTMLDialogElement.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  async function setup(roles: AdminRole[] = MOCK_ROLES, modules: PermissionModule[] = MOCK_MODULES) {
    const apiMock = {
      get: (url: string) => of(url === '/v1/admin/roles' ? roles : modules),
      post: vi.fn((_url: string, body: unknown) => of({ id: 'r3', ...(body as object), userCount: 0 })),
      put: vi.fn((url: string, body: unknown) => of({ id: url.split('/').pop(), ...(body as object), userCount: 1 })),
      delete: vi.fn(() => of({})),
    };

    await TestBed.configureTestingModule({
      imports: [OfficeAdminModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: apiMock }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoleManagementComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, apiMock };
  }

  async function flush() {
    await Promise.resolve();
    await Promise.resolve();
  }

  it('loads roles, computes KPI stats, and auto-selects the first role', async () => {
    const { component } = await setup();

    expect(component.roles().length).toBe(2);
    expect(component.selectedRoleId()).toBe('r1');
    expect(component.stats()).toMatchObject({
      totalRoles: 2,
      activeRoles: 1,
      totalAssignments: 1,
      totalCatalog: 5,
      moduleCount: 2,
    });
    expect(component.outsideCatalogCount()).toBe(1);
  });

  it('persists immediately on single assign, multi-select assign, and bulk remove', async () => {
    const { fixture, component, apiMock } = await setup();

    expect(fixture.nativeElement.querySelector('.studio-footer')).toBeNull();

    component.assignOne('role.manage');
    await flush();
    expect(apiMock.put).toHaveBeenLastCalledWith('/v1/admin/roles/r1', {
      name: 'System Administrator',
      orgUnitType: OrgUnitType.Organization,
      description: null,
      permissionKeys: ['user.view', 'case.legacy', 'role.manage'],
    });

    const check = (checked: boolean) => ({ target: Object.assign(document.createElement('input'), { checked }) }) as unknown as Event;
    component.onToggleAvailable('user.manage', check(true));
    component.onToggleAvailable('audit.view', check(true));
    component.assignSelected();
    await flush();
    expect(component.checkedAvailable()).toEqual([]);

    component.onToggleAssigned('user.view', check(true));
    component.onToggleAssigned('case.legacy', check(true));
    component.removeSelected();
    await flush();
    expect(component.assignedKeys()).not.toContain('user.view');
    expect(component.assignedKeys()).not.toContain('case.legacy');
    expect(component.availableAll().some((p) => p.key === 'case.legacy')).toBe(false);
  });

  it('supports Shift+Click range selection in the studio list', async () => {
    const { component } = await setup();
    component.selectRole(MOCK_ROLES[1]);

    const makeClick = (checked: boolean, shiftKey = false) => {
      const target = document.createElement('input');
      target.type = 'checkbox';
      target.checked = checked;
      const event = new MouseEvent('click', { shiftKey });
      Object.defineProperty(target, 'checked', { value: checked });
      Object.defineProperty(event, 'target', { value: target });
      return event;
    };

    // Available for Auditor: user.view, user.manage, role.manage
    component.onToggleAvailable('user.view', makeClick(true, false));
    component.onToggleAvailable('role.manage', makeClick(true, true));
    expect(component.checkedAvailable()).toEqual(['user.view', 'user.manage', 'role.manage']);
  });

  it('opens create role in a modal without changing the selected studio role and posts payload', async () => {
    const { fixture, component, apiMock } = await setup();
    component.openCreate();
    fixture.detectChanges();

    expect(component.selectedRoleId()).toBe('r1');
    const dialog = fixture.nativeElement.querySelector('.role-create-modal') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(component.createForm.controls.name.touched).toBe(false);

    const readOnly = component.presets().find((p) => p.id === 'readonly')!;
    component.applyPreset(readOnly);
    expect(component.createKeys()).toEqual(['user.view', 'audit.view', 'report.view']);

    component.createForm.setValue({
      name: 'Compliance Reader',
      orgUnitType: OrgUnitType.Branch,
      description: 'Read-only reviewer',
    });
    await component.submitCreate();

    expect(apiMock.post).toHaveBeenCalledWith('/v1/admin/roles', {
      name: 'Compliance Reader',
      orgUnitType: OrgUnitType.Branch,
      description: 'Read-only reviewer',
      permissionKeys: ['user.view', 'audit.view', 'report.view'],
    });
    expect(dialog.open).toBe(false);
  });

  it('opens edit details in a compact modal and saves name/unitType without touching permissions', async () => {
    const { fixture, component, apiMock } = await setup();
    component.openEdit(MOCK_ROLES[0]);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('.role-edit-modal') as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    component.editForm.setValue({
      name: 'Org Admin',
      orgUnitType: OrgUnitType.Organization,
      description: 'Top-level admin',
    });
    await component.submitEdit();

    expect(apiMock.put).toHaveBeenCalledWith('/v1/admin/roles/r1', {
      name: 'Org Admin',
      orgUnitType: OrgUnitType.Organization,
      description: 'Top-level admin',
      permissionKeys: ['user.view', 'case.legacy'],
    });
    expect(dialog.open).toBe(false);
  });

  it('duplicates only grantable permissions and preserves orgUnitType in the create modal', async () => {
    const { component } = await setup();
    component.openDuplicate(MOCK_ROLES[0]);

    expect(component.selectedRoleId()).toBe('r1');
    expect(component.createForm.controls.name.value).toBe('System Administrator (copy)');
    expect(component.createForm.controls.orgUnitType.value).toBe(OrgUnitType.Organization);
    expect(component.createKeys()).toEqual(['user.view']);
  });

  it('renders only the permission name in list rows', async () => {
    const { fixture } = await setup();
    const row = fixture.nativeElement.querySelector('.perm-row') as HTMLElement;
    expect(row.textContent?.trim()).toBe('Manage employees');
    expect(row.querySelector('.perm-key')).toBeNull();
    expect(row.querySelector('.perm-module')).toBeNull();
  });
});
