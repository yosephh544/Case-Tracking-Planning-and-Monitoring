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
    expect(component.mode()).toBe('edit');
    expect(component.editingId()).toBe('r1');
    expect(component.stats()).toMatchObject({
      totalRoles: 2,
      activeRoles: 1,
      unassignedRoles: 1,
      totalAssignments: 1,
      totalCatalog: 5,
      moduleCount: 2,
    });
    expect(component.outsideCatalogCount()).toBe(1);
  });

  it('persists immediately on single assign, multi-select assign, and bulk remove in edit mode', async () => {
    const { fixture, component, apiMock } = await setup();

    // No Save changes button rendered in edit mode
    expect(fixture.nativeElement.querySelector('.studio-footer')).toBeNull();

    // Single assign persists right away via PUT
    component.assignOne('role.manage');
    await flush();
    expect(apiMock.put).toHaveBeenLastCalledWith('/v1/admin/roles/r1', {
      name: 'System Administrator',
      orgUnitType: OrgUnitType.Organization,
      description: null,
      permissionKeys: ['user.view', 'case.legacy', 'role.manage'],
    });
    expect(component.assignedKeys()).toContain('role.manage');
    expect(component.dirty()).toBe(false);

    // Multi-select assign persists right away via PUT
    component.onToggleAvailable('user.manage', { target: Object.assign(document.createElement('input'), { checked: true }) } as unknown as Event);
    component.onToggleAvailable('audit.view', { target: Object.assign(document.createElement('input'), { checked: true }) } as unknown as Event);
    expect(component.checkedAvailable().length).toBe(2);

    component.assignSelected();
    await flush();
    expect(component.checkedAvailable()).toEqual([]);
    expect(apiMock.put).toHaveBeenLastCalledWith('/v1/admin/roles/r1', {
      name: 'System Administrator',
      orgUnitType: OrgUnitType.Organization,
      description: null,
      permissionKeys: expect.arrayContaining(['user.view', 'case.legacy', 'role.manage', 'user.manage', 'audit.view']),
    });

    // Bulk remove persists right away via PUT
    component.onToggleAssigned('user.view', { target: Object.assign(document.createElement('input'), { checked: true }) } as unknown as Event);
    component.onToggleAssigned('case.legacy', { target: Object.assign(document.createElement('input'), { checked: true }) } as unknown as Event);
    component.removeSelected();
    await flush();
    expect(component.assignedKeys()).not.toContain('user.view');
    expect(component.assignedKeys()).not.toContain('case.legacy');
    expect(component.availableAll().some((p) => p.key === 'case.legacy')).toBe(false);
  });

  it('supports Shift+Click range selection across filtered available permissions', async () => {
    const { component } = await setup();
    component.requestCreate();

    // Available order: user.view, user.manage, role.manage, audit.view, report.view
    const makeClick = (checked: boolean, shiftKey = false) => {
      const target = document.createElement('input');
      target.type = 'checkbox';
      target.checked = checked;
      const event = new MouseEvent('click', { shiftKey });
      Object.defineProperty(event, 'target', { value: target });
      return event;
    };

    component.onToggleAvailable('user.view', makeClick(true, false));
    component.onToggleAvailable('role.manage', makeClick(true, true));
    expect(component.checkedAvailable()).toEqual(['user.view', 'user.manage', 'role.manage']);
  });

  it('applies read-only and full presets dynamically in create mode and posts payload', async () => {
    const { component, apiMock } = await setup();
    component.requestCreate();

    const readOnly = component.presets().find((p) => p.id === 'readonly')!;
    expect(readOnly.keys).toEqual(['user.view', 'audit.view', 'report.view']);

    component.applyPreset(readOnly);
    expect(component.assignedKeys()).toEqual(readOnly.keys);

    component.form.controls.name.setValue('Compliance Reader');
    component.form.controls.orgUnitType.setValue(OrgUnitType.Branch);
    component.form.controls.description.setValue('Read-only reviewer');
    await component.save();

    expect(apiMock.post).toHaveBeenCalledWith('/v1/admin/roles', {
      name: 'Compliance Reader',
      orgUnitType: OrgUnitType.Branch,
      description: 'Read-only reviewer',
      permissionKeys: ['user.view', 'audit.view', 'report.view'],
    });
  });

  it('filters permissions by module and resets filters cleanly', async () => {
    const { component } = await setup();
    component.requestCreate();

    component.availableModule.set('reports');
    expect(component.filteredAvailable().map((p) => p.key)).toEqual(['report.view']);

    component.clearAvailableFilters();
    expect(component.filteredAvailable().length).toBe(5);
  });

  it('duplicates only grantable permissions and preserves orgUnitType', async () => {
    const { component } = await setup();

    component.requestDuplicate(MOCK_ROLES[0]);
    expect(component.mode()).toBe('create');
    expect(component.form.controls.name.value).toBe('System Administrator (copy)');
    expect(component.form.controls.orgUnitType.value).toBe(OrgUnitType.Organization);
    expect(component.assignedKeys()).toEqual(['user.view']);
  });

  it('renders only the permission name in list rows', async () => {
    const { fixture } = await setup();
    const row = fixture.nativeElement.querySelector('.perm-row') as HTMLElement;
    expect(row.textContent?.trim()).toBe('Manage employees');
    expect(row.querySelector('.perm-key')).toBeNull();
    expect(row.querySelector('.perm-module')).toBeNull();
    expect(row.textContent).not.toContain('Create and manage employee accounts');
  });
});
