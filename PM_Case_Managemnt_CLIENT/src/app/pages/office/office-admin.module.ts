import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OrganizationUnitsComponent } from './organization/organization-units.component';
import { ReportComponent } from './reports/report.component';
import { RoleManagementComponent } from './roles/role-management.component';
import { UserManagementComponent } from './users/user-management.component';
import { AuditLogComponent } from './settings/audit-log.component';
import { OrganizationSettingsComponent } from './settings/organization-settings.component';
import { SmsTemplatesComponent } from './settings/sms-templates.component';
import { Permissions } from '../../shared/models/enums';
import { SharedModule } from '../../shared/shared.module';

const routes: Routes = [
  { path: 'users', component: UserManagementComponent, data: { permission: Permissions.UserView }, title: 'Employees' },
  { path: 'organization', component: OrganizationUnitsComponent, data: { permission: Permissions.OrgUnitManage }, title: 'Organization units' },
  { path: 'reports', component: ReportComponent, data: { permission: Permissions.ReportView }, title: 'Organization performance' },
  { path: 'roles', component: RoleManagementComponent, data: { permission: Permissions.RoleManage }, title: 'Roles & permissions' },
  { path: 'sms-templates', component: SmsTemplatesComponent, data: { permission: Permissions.SmsTemplateManage }, title: 'SMS templates' },
  { path: 'settings', component: OrganizationSettingsComponent, data: { permission: Permissions.TenantManage }, title: 'Organization settings' },
  { path: 'audit-log', component: AuditLogComponent, data: { permission: Permissions.AuditView }, title: 'Audit log' },
];

@NgModule({
  declarations: [
    UserManagementComponent,
    OrganizationUnitsComponent,
    ReportComponent,
    RoleManagementComponent,
    SmsTemplatesComponent,
    OrganizationSettingsComponent,
    AuditLogComponent,
  ],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class OfficeAdminModule {}
