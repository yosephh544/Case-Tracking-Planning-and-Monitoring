import { NgModule, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { App } from './app';
import { authInterceptor } from './http-interceptors/auth.interceptor';
import { OfficeLayoutComponent } from './layouts/office-layout/office-layout.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';
import { ChangePasswordComponent } from './pages/office/change-password/change-password.component';
import { DashboardComponent } from './pages/office/dashboard/dashboard.component';
import { LoginComponent } from './pages/office/login/login.component';
import { CaseStatusComponent } from './pages/public/case-status/case-status.component';
import { TrackComponent } from './pages/public/track/track.component';
import { SharedModule } from './shared/shared.module';

@NgModule({
  declarations: [
    App,
    PublicLayoutComponent,
    OfficeLayoutComponent,
    TrackComponent,
    CaseStatusComponent,
    LoginComponent,
    DashboardComponent,
    ChangePasswordComponent,
  ],
  imports: [BrowserModule, AppRoutingModule, SharedModule],
  providers: [provideBrowserGlobalErrorListeners(), provideHttpClient(withInterceptors([authInterceptor]))],
  bootstrap: [App],
})
export class AppModule {}
