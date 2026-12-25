import { FileViewerComponent } from './file-viewer.component';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Permissions } from '../../shared/models/enums';
import { SharedModule } from '../../shared/shared.module';
import { CaseDetailComponent } from './case-detail.component';
import { CaseListComponent } from './case-list.component';
import { CaseNewComponent } from './case-new.component';
import { CaseQueueComponent } from './case-queue.component';
import { CasePlaceholderComponent } from './case-placeholder.component';

const routes: Routes = [
  { path: '', component: CaseListComponent, data: { permission: Permissions.CaseView }, title: 'Cases' },
  {
    path: 'new',
    component: CaseNewComponent,
    data: { permission: Permissions.CaseCreate },
    title: 'New case',
  },
  { path: 'queue', component: CaseQueueComponent, data: { permission: Permissions.CaseDecide }, title: 'My queue' },
  { path: 'case-types', redirectTo: '/office/config/case-types', pathMatch: 'full' },
  { path: ':id', component: CaseDetailComponent, data: { permission: Permissions.CaseView }, title: 'Case details' },
];

@NgModule({
  declarations: [CaseListComponent, CaseDetailComponent, CaseNewComponent, CaseQueueComponent, CasePlaceholderComponent, FileViewerComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class CaseModule {}
