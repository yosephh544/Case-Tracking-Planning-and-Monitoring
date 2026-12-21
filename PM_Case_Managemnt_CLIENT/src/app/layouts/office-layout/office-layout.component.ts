import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../auth/auth.service';
import { Permissions } from '../../shared/models/enums';

@Component({
  selector: 'app-office-layout',
  standalone: false,
  template: `
    <div class="office-shell">
      <a class="skip-link" href="#main-content">Skip to content</a>
      @if (menuOpen()) {
        <button class="nav-scrim" type="button" aria-label="Close navigation" (click)="closeNav()"></button>
      }

      <aside class="sidebar" [class.sidebar-open]="menuOpen()" id="office-sidebar">
        <div class="sidebar-brand">
          <app-brand link="/office" />
          <span class="portal-label">STAFF PORTAL</span>
        </div>

        <nav class="side-navigation" aria-label="Staff portal">
          <span class="nav-heading">WORKSPACE</span>
          <a
            routerLink="/office"
            routerLinkActive="nav-active"
            [routerLinkActiveOptions]="{ exact: true }"
            (click)="closeNav()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3.5" y="3.5" width="7" height="7" rx="1.5"></rect>
              <rect x="13.5" y="3.5" width="7" height="7" rx="1.5"></rect>
              <rect x="3.5" y="13.5" width="7" height="7" rx="1.5"></rect>
              <rect x="13.5" y="13.5" width="7" height="7" rx="1.5"></rect>
            </svg>
            <span>Overview</span>
          </a>

          @if (auth.hasPermission(permissions.UserView)) {
            <span class="nav-heading nav-heading-spaced">PEOPLE & ACCESS</span>
            <a routerLink="/office/users" routerLinkActive="nav-active" (click)="closeNav()">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3"></circle>
                <path d="M3.5 19v-1.2A4.8 4.8 0 0 1 8.3 13h1.4a4.8 4.8 0 0 1 4.8 4.8V19z"></path>
                <path d="M16 5.2a3 3 0 0 1 0 5.6M17 13.4a4.6 4.6 0 0 1 3.5 4.4V19"></path>
              </svg>
              <span>Employees</span>
            </a>
          }

          @if (auth.hasPermission(permissions.OrgUnitManage)) {
            <a routerLink="/office/organization" routerLinkActive="nav-active" (click)="closeNav()">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="8" y="3" width="8" height="5" rx="1.5"></rect>
                <rect x="2.5" y="16" width="7" height="5" rx="1.5"></rect>
                <rect x="14.5" y="16" width="7" height="5" rx="1.5"></rect>
                <path d="M12 8v4M6 16v-4h12v4"></path>
              </svg>
              <span>Organization units</span>
            </a>
          }

          @if (auth.hasPermission(permissions.RoleManage)) {
            <a routerLink="/office/roles" routerLinkActive="nav-active" (click)="closeNav()">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3 20 6v5.3c0 4.5-3 7.7-8 9.7-5-2-8-5.2-8-9.7V6z"></path>
                <path d="m8.5 12 2.2 2.2 4.8-5"></path>
              </svg>
              <span>Roles & permissions</span>
            </a>
          }
        </nav>

        <div class="sidebar-bottom">
          <div class="security-note">
            <span class="security-indicator" aria-hidden="true"></span>
            <span>Secure staff workspace</span>
          </div>
          @if (auth.user(); as user) {
            <div class="account">
              <div class="avatar" aria-hidden="true">{{ user.fullName.slice(0, 1).toUpperCase() }}</div>
              <div class="account-copy">
                <strong>{{ user.fullName }}</strong>
                <span>{{ user.orgUnitName }}</span>
              </div>
              <button type="button" class="sign-out" (click)="auth.logout()" aria-label="Sign out">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10"></path>
                  <path d="M14 8l4 4-4 4M18 12H9"></path>
                </svg>
              </button>
            </div>
          }
        </div>
      </aside>

      <div class="main-shell">
        <header class="topbar">
          <button
            class="menu-toggle"
            type="button"
            aria-label="Open navigation"
            aria-controls="office-sidebar"
            [attr.aria-expanded]="menuOpen()"
            (click)="toggleNav()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16"></path>
            </svg>
          </button>
          <div class="page-context">
            <span class="context-overline">CASE TRACKING</span>
            <strong>Team workspace</strong>
          </div>
          <div class="topbar-status"><span aria-hidden="true"></span> Staff portal</div>
        </header>

        <main class="content" id="main-content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styleUrl: './office-layout.component.css',
})
export class OfficeLayoutComponent {
  readonly auth = inject(AuthService);
  readonly permissions = Permissions;
  readonly menuOpen = signal(false);

  toggleNav(): void {
    this.menuOpen.update((open) => !open);
  }

  closeNav(): void {
    this.menuOpen.set(false);
  }
}
