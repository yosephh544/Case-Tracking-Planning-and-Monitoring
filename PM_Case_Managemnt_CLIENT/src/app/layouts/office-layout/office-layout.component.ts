import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { Permissions } from '../../shared/models/enums';
import { environment } from '../../../environments/environment';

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
          <app-brand link="/office" tone="light" subtitle="Staff portal" />
          <button class="sidebar-close" type="button" aria-label="Close navigation" (click)="closeNav()">
            <app-icon name="close" />
          </button>
        </div>

        <nav class="side-navigation" aria-label="Staff portal">
          <span class="nav-heading">Workspace</span>
          <a
            routerLink="/office"
            routerLinkActive="nav-active"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: true }"
            (click)="closeNav()"
          >
            <span class="nav-icon" aria-hidden="true"><app-icon name="dashboard" /></span>
            <span>Overview</span>
          </a>

          @if (hasAny(permissions.CaseView, permissions.CaseCreate, permissions.CaseDecide, permissions.WorkflowManage)) {
            <span class="nav-heading nav-heading-spaced">Case management</span>
          }
          @if (auth.hasPermission(permissions.CaseView)) {
            <a
              routerLink="/office/cases"
              routerLinkActive="nav-active"
              ariaCurrentWhenActive="page"
              [routerLinkActiveOptions]="{ exact: true }"
              (click)="closeNav()"
            >
              <span class="nav-icon" aria-hidden="true"><app-icon name="file-text" /></span>
              <span>Cases</span>
            </a>
          }
          @if (auth.hasPermission(permissions.CaseCreate)) {
            <a routerLink="/office/cases/new" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="plus" /></span>
              <span>New case</span>
            </a>
          }
          @if (auth.hasPermission(permissions.CaseDecide)) {
            <a routerLink="/office/cases/queue" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="inbox" /></span>
              <span>My queue</span>
            </a>
          }
          @if (auth.hasPermission(permissions.WorkflowManage)) {
            <a routerLink="/office/cases/case-types" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="layers" /></span>
              <span>Case types</span>
            </a>
          }

          @if (auth.hasPermission(permissions.UserView)) {
            <span class="nav-heading nav-heading-spaced">People &amp; access</span>
            <a routerLink="/office/users" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="users" /></span>
              <span>Employees</span>
            </a>
          }

          @if (auth.hasPermission(permissions.OrgUnitManage)) {
            <a routerLink="/office/organization" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="building" /></span>
              <span>Organization units</span>
            </a>
          }

          @if (auth.hasPermission(permissions.ReportView)) {
            <a routerLink="/office/reports" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="activity" /></span>
              <span>Performance report</span>
            </a>
          }

          @if (auth.hasPermission(permissions.RoleManage)) {
            <a routerLink="/office/roles" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="shield-check" /></span>
              <span>Roles &amp; permissions</span>
            </a>
          }

          @if (hasAny(permissions.SmsTemplateManage, permissions.TenantManage, permissions.AuditView)) {
            <span class="nav-heading nav-heading-spaced">Configuration</span>
          }
          @if (auth.hasPermission(permissions.SmsTemplateManage)) {
            <a routerLink="/office/sms-templates" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="message" /></span>
              <span>SMS templates</span>
            </a>
          }
          @if (auth.hasPermission(permissions.TenantManage)) {
            <a routerLink="/office/settings" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="settings" /></span>
              <span>Organization settings</span>
            </a>
          }
          @if (auth.hasPermission(permissions.AuditView)) {
            <a routerLink="/office/audit-log" routerLinkActive="nav-active" ariaCurrentWhenActive="page" (click)="closeNav()">
              <span class="nav-icon" aria-hidden="true"><app-icon name="history" /></span>
              <span>Audit log</span>
            </a>
          }
        </nav>

        <div class="sidebar-bottom">
          @if (auth.user(); as user) {
            <div class="scope-card">
              <span class="scope-icon" aria-hidden="true"><app-icon name="building" /></span>
              <div>
                <small>Organization unit</small>
                <strong>{{ user.orgUnitName }}</strong>
              </div>
            </div>
          }
          <div class="security-note">
            <span class="security-indicator" aria-hidden="true"></span>
            <span>Secure staff workspace</span>
          </div>
        </div>
      </aside>

      <div class="main-shell">
        <header class="topbar">
          <button
            #menuToggle
            class="menu-toggle"
            type="button"
            aria-label="Open navigation"
            aria-controls="office-sidebar"
            [attr.aria-expanded]="menuOpen()"
            (click)="toggleNav()"
          >
            <app-icon name="menu" />
          </button>
          <div class="page-context">
            <span class="context-overline">{{ pageContext().eyebrow }}</span>
            <strong>{{ pageContext().title }}</strong>
          </div>
          <div class="topbar-actions">
            <app-theme-toggle />
            <div class="topbar-status"><span aria-hidden="true"></span> Staff portal</div>
          </div>
          @if (auth.user(); as user) {
            <div class="account" #account>
              <button
                #accountToggle
                class="account-toggle"
                type="button"
                aria-label="Account menu"
                aria-controls="account-menu"
                [attr.aria-expanded]="accountOpen()"
                (click)="accountOpen.set(!accountOpen())"
              >
                <span class="avatar" aria-hidden="true">
                  {{ initials(user.fullName) }}
                  <span class="online-dot"></span>
                </span>
                <span class="account-copy">
                  <strong>{{ user.fullName }}</strong>
                  <small>{{ user.roles[0] || user.orgUnitName }}</small>
                </span>
                <app-icon class="chevron" name="chevron-down" />
              </button>
              @if (accountOpen()) {
                <div class="account-menu" id="account-menu">
                  <div class="account-details">
                    <span class="avatar" aria-hidden="true">{{ initials(user.fullName) }}</span>
                    <div class="account-detail-copy">
                      <strong>{{ user.fullName }}</strong>
                      <span>{{ user.username }}</span>
                    </div>
                  </div>
                  <div class="account-meta">
                    <span><app-icon name="building" />{{ user.orgUnitName }}</span>
                    @if (user.roles.length) {
                      <span><app-icon name="shield-check" />{{ user.roles.join(', ') }}</span>
                    }
                  </div>
                  <div class="account-actions">
                    <a class="account-action" routerLink="/office/change-password" (click)="accountOpen.set(false)">
                      <span class="action-icon" aria-hidden="true"><app-icon name="key" /></span>
                      <span><strong>Change password</strong><small>Update your sign-in password</small></span>
                    </a>
                    <button class="account-action account-sign-out" type="button" (click)="auth.logout()">
                      <span class="action-icon" aria-hidden="true"><app-icon name="logout" /></span>
                      <span><strong>Log out</strong><small>End this staff session</small></span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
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
  readonly appName = environment.appName;
  readonly menuOpen = signal(false);
  readonly accountOpen = signal(false);
  private readonly router = inject(Router);
  readonly pageContext = signal(this.contextFor(this.router.url));
  private readonly account = viewChild<ElementRef<HTMLElement>>('account');
  private readonly accountToggle = viewChild<ElementRef<HTMLElement>>('accountToggle');
  private readonly menuToggle = viewChild<ElementRef<HTMLElement>>('menuToggle');

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.pageContext.set(this.contextFor(event.urlAfterRedirects));
        this.closeNav();
      });
  }

  // Close the account menu on a click or keyboard focus outside it.
  @HostListener('document:click', ['$event.target'])
  @HostListener('document:focusin', ['$event.target'])
  closeAccountOutside(target: EventTarget | null): void {
    if (!this.account()?.nativeElement.contains(target as Node)) this.accountOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  closeOnEscape(): void {
    if (this.accountOpen()) {
      this.accountOpen.set(false);
      this.accountToggle()?.nativeElement.focus();
      return;
    }
    if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.menuToggle()?.nativeElement.focus();
    }
  }

  hasAny(...keys: string[]): boolean {
    return keys.some((key) => this.auth.hasPermission(key));
  }

  toggleNav(): void {
    this.menuOpen.update((open) => !open);
  }

  closeNav(): void {
    this.menuOpen.set(false);
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part[0]).join('') || '?').toUpperCase();
  }

  private contextFor(url: string): { eyebrow: string; title: string } {
    const path = url.split(/[?#]/)[0];
    if (path === '/office') return { eyebrow: 'Workspace', title: 'Overview' };
    if (path === '/office/cases/new') return { eyebrow: 'Case management', title: 'New case' };
    if (path === '/office/cases/queue') return { eyebrow: 'Case management', title: 'My queue' };
    if (path === '/office/cases/case-types') return { eyebrow: 'Case management', title: 'Case types & workflows' };
    if (path.startsWith('/office/cases/')) return { eyebrow: 'Case management', title: 'Case details' };
    if (path === '/office/cases') return { eyebrow: 'Case management', title: 'Cases' };
    if (path.startsWith('/office/users')) return { eyebrow: 'People & access', title: 'Employees' };
    if (path.startsWith('/office/organization')) return { eyebrow: 'People & access', title: 'Organization units' };
    if (path.startsWith('/office/reports')) return { eyebrow: 'Reports', title: 'Organization performance' };
    if (path.startsWith('/office/roles')) return { eyebrow: 'People & access', title: 'Roles & permissions' };
    if (path.startsWith('/office/sms-templates')) return { eyebrow: 'Configuration', title: 'SMS templates' };
    if (path.startsWith('/office/settings')) return { eyebrow: 'Configuration', title: 'Organization settings' };
    if (path.startsWith('/office/audit-log')) return { eyebrow: 'Configuration', title: 'Audit log' };
    if (path.startsWith('/office/change-password')) return { eyebrow: 'Account', title: 'Change password' };
    return { eyebrow: this.appName, title: 'Team workspace' };
  }
}
