import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OrganizationUnitsComponent } from './organization/organization-units.component';
import { RoleManagementComponent } from './roles/role-management.component';
import { UserManagementComponent } from './users/user-management.component';
import { Permissions } from '../../shared/models/enums';
import { SharedModule } from '../../shared/shared.module';

const routes: Routes = [
  { path: 'users', component: UserManagementComponent, data: { permission: Permissions.UserView }, title: 'Employees' },
  { path: 'organization', component: OrganizationUnitsComponent, data: { permission: Permissions.OrgUnitManage }, title: 'Organization units' },
  { path: 'roles', component: RoleManagementComponent, data: { permission: Permissions.RoleManage }, title: 'Roles & permissions' },
];

@NgModule({
  declarations: [UserManagementComponent, OrganizationUnitsComponent, RoleManagementComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class OfficeAdminModule {}
