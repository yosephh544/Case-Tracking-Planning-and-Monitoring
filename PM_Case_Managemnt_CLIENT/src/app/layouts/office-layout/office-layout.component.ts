import { Component, inject } from '@angular/core';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-office-layout',
  standalone: false,
  template: `
    <div class="shell">
      <header class="topbar">
        <app-brand link="/office" />
        <nav class="nav" aria-label="Office">
          <a routerLink="/office" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Dashboard</a>
          @if (auth.user(); as user) {
            <span class="user">
              <strong>{{ user.fullName }}</strong>
              <small>{{ user.orgUnitName }}</small>
            </span>
          }
          <button type="button" (click)="auth.logout()">Sign out</button>
        </nav>
      </header>
      <main class="content">
        <router-outlet />
      </main>
    </div>
  `,
  styleUrl: '../public-layout/layout.css',
})
export class OfficeLayoutComponent {
  readonly auth = inject(AuthService);
}
