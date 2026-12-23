import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { employeePortalGuard, officeAuthGuard, officeGuestGuard, publicCaseGuard, publicPortalGuard } from './auth/guards';
import { isEmployeePortal } from './auth/portal-mode';
import { OfficeLayoutComponent } from './layouts/office-layout/office-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';
import { ChangePasswordComponent } from './pages/office/change-password/change-password.component';
import { DashboardComponent } from './pages/office/dashboard/dashboard.component';
import { LoginComponent } from './pages/office/login/login.component';
import { CaseStatusComponent } from './pages/public/case-status/case-status.component';
import { TrackComponent } from './pages/public/track/track.component';

const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: isEmployeePortal ? 'office/login' : 'track' },
  {
    path: 'track',
    component: PublicLayoutComponent,
    canActivate: [publicPortalGuard],
    children: [
      { path: '', component: TrackComponent, title: 'Track your case' },
      { path: 'status', component: CaseStatusComponent, canActivate: [publicCaseGuard], title: 'Case status' },
    ],
  },
  { path: 'office/login', component: LoginComponent, canActivate: [employeePortalGuard, officeGuestGuard], title: 'Staff sign in' },
  {
    path: 'office',
    component: OfficeLayoutComponent,
    canActivate: [employeePortalGuard, officeAuthGuard],
    canActivateChild: [employeePortalGuard, officeAuthGuard],
    children: [
      { path: '', pathMatch: 'full', component: DashboardComponent, title: 'Overview' },
      { path: 'change-password', component: ChangePasswordComponent, title: 'Change password' },
      { path: 'cases', loadChildren: () => import('./pages/Case/case.module').then((m) => m.CaseModule) },
      { path: '', loadChildren: () => import('./pages/office/office-admin.module').then((m) => m.OfficeAdminModule) },
    ],
  },
  { path: '**', redirectTo: isEmployeePortal ? 'office/login' : 'track' },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
