import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { ApiError, PagedRequest, PagedResult } from '../../../shared/models/api-response';
import { UserListItem } from '../../../shared/models/auth.models';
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

  readonly canViewUsers = this.auth.hasPermission(Permissions.UserView);
  readonly request = signal<PagedRequest>({ page: 1, pageSize: 10, search: '' });
  readonly result = signal<PagedResult<UserListItem> | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (this.canViewUsers) void this.load();
  }

  search(term: string): void {
    this.request.update((r) => ({ ...r, search: term.trim(), page: 1 }));
    void this.load();
  }

  goTo(page: number): void {
    this.request.update((r) => ({ ...r, page }));
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.getPaged<UserListItem>('/v1/users', { ...this.request() })));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load users.');
    } finally {
      this.loading.set(false);
    }
  }
}
