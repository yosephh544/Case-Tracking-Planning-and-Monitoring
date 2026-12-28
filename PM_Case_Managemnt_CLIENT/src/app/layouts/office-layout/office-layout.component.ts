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
  templateUrl: './office-layout.component.html',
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
    if (path.startsWith('/office/reports')) return { eyebrow: 'People & access', title: 'Performance report' };
    if (path.startsWith('/office/roles')) return { eyebrow: 'People & access', title: 'Roles & permissions' };
    if (path.startsWith('/office/audit-log')) return { eyebrow: 'System', title: 'Audit log' };
    if (path.startsWith('/office/config/case-types')) return { eyebrow: 'Configuration', title: 'Case types' };
    if (path.startsWith('/office/config/required-files')) return { eyebrow: 'Configuration', title: 'Required files' };
    if (path.startsWith('/office/config/service-areas')) return { eyebrow: 'Configuration', title: 'Service areas' };
    if (path.startsWith('/office/config/positions')) return { eyebrow: 'Configuration', title: 'Positions' };
    if (path.startsWith('/office/config/budget-years')) return { eyebrow: 'Configuration', title: 'Budget years' };
    if (path.startsWith('/office/config/sms-templates')) return { eyebrow: 'Configuration', title: 'SMS templates' };
    if (path.startsWith('/office/config/settings')) return { eyebrow: 'Configuration', title: 'Settings' };
    if (path.startsWith('/office/config')) return { eyebrow: 'System', title: 'Configuration' };
    if (path.startsWith('/office/change-password')) return { eyebrow: 'Account', title: 'Change password' };
    return { eyebrow: this.appName, title: 'Team workspace' };
  }
}
