import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Permissions } from '../../shared/models/enums';
import { SharedModule } from '../../shared/shared.module';
import { CaseDetailComponent } from './case-detail.component';
import { CaseListComponent } from './case-list.component';
import { CasePlaceholderComponent } from './case-placeholder.component';

const routes: Routes = [
  { path: '', component: CaseListComponent, data: { permission: Permissions.CaseView }, title: 'Cases' },
  {
    path: 'new',
    component: CasePlaceholderComponent,
    data: {
      permission: Permissions.CaseCreate,
      eyebrow: 'Case management',
      title: 'New case',
      description: 'Case intake, applicant lookup, case types, and required documents will be added here.',
    },
    title: 'New case',
  },
  {
    path: 'queue',
    component: CasePlaceholderComponent,
    data: {
      permission: Permissions.CaseDecide,
      eyebrow: 'Case management',
      title: 'My queue',
      description: 'Assigned subcases, review decisions, returns, and escalations will be added here.',
    },
    title: 'My queue',
  },
  {
    path: 'case-types',
    component: CasePlaceholderComponent,
    data: {
      permission: Permissions.WorkflowManage,
      eyebrow: 'Case management',
      title: 'Case types & workflows',
      description: 'Service catalog, SLA timers, document checklists, and routing steps will be added here.',
    },
    title: 'Case types & workflows',
  },
  { path: ':id', component: CaseDetailComponent, data: { permission: Permissions.CaseView }, title: 'Case details' },
];

@NgModule({
  declarations: [CaseListComponent, CaseDetailComponent, CasePlaceholderComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class CaseModule {}
