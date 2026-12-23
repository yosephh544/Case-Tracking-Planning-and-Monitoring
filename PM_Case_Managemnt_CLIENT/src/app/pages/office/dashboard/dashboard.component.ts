import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { ApiError } from '../../../shared/models/api-response';
import { DashboardSummary } from '../../../shared/models/admin.models';
import { Permissions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';

interface Shortcut {
  title: string;
  description: string;
  route: string;
  permission: string;
  icon: IconName;
  tone: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  readonly permissions = Permissions;
  readonly today = new Date();

  readonly summary = signal<DashboardSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly shortcuts = computed(() =>
    (
      [
        {
          title: 'Manage employees',
          description: 'Create accounts, update access, and keep employee records current.',
          route: '/office/users',
          permission: Permissions.UserView,
          icon: 'users',
          tone: 'blue',
        },
        {
          title: 'Organization units',
          description: 'Keep departments and reporting structure aligned.',
          route: '/office/organization',
          permission: Permissions.OrgUnitManage,
          icon: 'building',
          tone: 'teal',
        },
        {
          title: 'Performance report',
          description: 'Review an organogram of unit performance and overall readiness.',
          route: '/office/reports',
          permission: Permissions.ReportView,
          icon: 'activity',
          tone: 'blue',
        },
        {
          title: 'Roles & permissions',
          description: 'Give teams the access they need, and no more.',
          route: '/office/roles',
          permission: Permissions.RoleManage,
          icon: 'shield-check',
          tone: 'violet',
        },
        {
          title: 'SMS templates',
          description: 'Edit the messages sent to customers for each case event.',
          route: '/office/config/sms-templates',
          permission: Permissions.SmsTemplateManage,
          icon: 'message',
          tone: 'amber',
        },
        {
          title: 'Organization settings',
          description: 'Maintain your organization name and SMS sender identity.',
          route: '/office/config/settings',
          permission: Permissions.TenantManage,
          icon: 'settings',
          tone: 'rose',
        },
        {
          title: 'Audit log',
          description: 'Review a traceable record of changes made in the workspace.',
          route: '/office/audit-log',
          permission: Permissions.AuditView,
          icon: 'history',
          tone: 'success',
        },
      ] satisfies Shortcut[]
    ).filter((item) => this.auth.hasPermission(item.permission)),
  );

  ngOnInit(): void {
    if (this.auth.hasPermission(Permissions.UserView)) void this.loadSummary();
  }

  ratio(value: number | undefined): number {
    const total = this.summary()?.totalUsers ?? 0;
    if (!total || value === undefined) return 0;
    return Math.min(1, value / total);
  }

  private async loadSummary(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.summary.set(await firstValueFrom(this.api.get<DashboardSummary>('/v1/users/summary')));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load the workspace overview.');
    } finally {
      this.loading.set(false);
    }
  }
}
