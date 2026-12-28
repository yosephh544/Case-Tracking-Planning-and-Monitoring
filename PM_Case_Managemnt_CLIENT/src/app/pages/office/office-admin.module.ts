import { inject, NgModule } from '@angular/core';
import { CanActivateFn, Router, RouterModule, Routes } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { OrganizationUnitsComponent } from './organization/organization-units.component';
import { ReportComponent } from './reports/report.component';
import { RoleManagementComponent } from './roles/role-management.component';
import { UserManagementComponent } from './users/user-management.component';
import { AuditLogComponent } from './settings/audit-log.component';
import { BudgetYearsComponent } from './settings/budget-years.component';
import { CaseTypesComponent } from './settings/case-types.component';
import { CONFIG_TABS, ConfigurationComponent } from './settings/configuration.component';
import { OrganizationSettingsComponent } from './settings/organization-settings.component';
import { RequiredFilesComponent } from './settings/required-files.component';
import { PositionsComponent } from './settings/positions.component';
import { ServiceAreasComponent } from './settings/service-areas.component';
import { SmsTemplatesComponent } from './settings/sms-templates.component';
import { Permissions } from '../../shared/models/enums';
import { SharedModule } from '../../shared/shared.module';

// Redirects /office/config to the first tab the signed-in employee is permitted to open.
const defaultConfigRedirect: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const first = CONFIG_TABS.find((tab) => auth.hasPermission(tab.permission));
  return first ? router.createUrlTree(['/office/config', first.route]) : router.createUrlTree(['/office']);
};

const routes: Routes = [
  { path: 'users', component: UserManagementComponent, data: { permission: Permissions.UserView }, title: 'Employees' },
  { path: 'organization', component: OrganizationUnitsComponent, data: { permission: Permissions.OrgUnitManage }, title: 'Organization units' },
  { path: 'reports', component: ReportComponent, data: { permission: Permissions.ReportView }, title: 'Organization performance' },
  { path: 'roles', component: RoleManagementComponent, data: { permission: Permissions.RoleManage }, title: 'Roles & permissions' },
  { path: 'audit-log', component: AuditLogComponent, data: { permission: Permissions.AuditView }, title: 'Audit log' },
  {
    path: 'config',
    component: ConfigurationComponent,
    children: [
      { path: '', pathMatch: 'full', canActivate: [defaultConfigRedirect], component: ConfigurationComponent },
      { path: 'case-types', component: CaseTypesComponent, data: { permission: Permissions.WorkflowManage }, title: 'Case types' },
      { path: 'required-files', component: RequiredFilesComponent, data: { permission: Permissions.WorkflowManage }, title: 'Required files' },
      { path: 'service-areas', component: ServiceAreasComponent, data: { permission: Permissions.WorkflowManage }, title: 'Service areas' },
      { path: 'positions', component: PositionsComponent, data: { permission: Permissions.UserManage }, title: 'Positions' },
      { path: 'budget-years', component: BudgetYearsComponent, data: { permission: Permissions.TenantManage }, title: 'Budget years' },
      { path: 'sms-templates', component: SmsTemplatesComponent, data: { permission: Permissions.SmsTemplateManage }, title: 'SMS templates' },
      { path: 'settings', component: OrganizationSettingsComponent, data: { permission: Permissions.TenantManage }, title: 'Organization settings' },
      { path: 'organization', redirectTo: '/office/organization', pathMatch: 'full' },
      { path: 'roles', redirectTo: '/office/roles', pathMatch: 'full' },
      { path: 'audit-log', redirectTo: '/office/audit-log', pathMatch: 'full' },
    ],
  },
  // Legacy URL redirects so existing bookmarks continue to work.
  { path: 'sms-templates', redirectTo: 'config/sms-templates', pathMatch: 'full' },
  { path: 'settings', redirectTo: 'config/settings', pathMatch: 'full' },
];

@NgModule({
  declarations: [
    UserManagementComponent,
    OrganizationUnitsComponent,
    ReportComponent,
    RoleManagementComponent,
    ConfigurationComponent,
    CaseTypesComponent,
    RequiredFilesComponent,
    ServiceAreasComponent,
    PositionsComponent,
    BudgetYearsComponent,
    SmsTemplatesComponent,
    OrganizationSettingsComponent,
    AuditLogComponent,
  ],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class OfficeAdminModule {}
