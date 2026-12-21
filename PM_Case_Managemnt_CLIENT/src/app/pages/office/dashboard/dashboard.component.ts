import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { ApiError } from '../../../shared/models/api-response';
import { DashboardSummary } from '../../../shared/models/admin.models';
import { Permissions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';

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

  readonly summary = signal<DashboardSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly shortcuts = computed(() =>
    [
      {
        title: 'Manage employees',
        description: 'Create accounts, update access, and keep employee records current.',
        route: '/office/users',
        permission: Permissions.UserView,
        marker: '01',
      },
      {
        title: 'Organization units',
        description: 'Keep departments and reporting structure aligned.',
        route: '/office/organization',
        permission: Permissions.OrgUnitManage,
        marker: '02',
      },
      {
        title: 'Roles & permissions',
        description: 'Give teams the access they need, and no more.',
        route: '/office/roles',
        permission: Permissions.RoleManage,
        marker: '03',
      },
    ].filter((item) => this.auth.hasPermission(item.permission)),
  );

  ngOnInit(): void {
    if (this.auth.hasPermission(Permissions.UserView)) void this.loadSummary();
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
