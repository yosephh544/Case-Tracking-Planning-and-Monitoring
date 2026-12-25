import { Component, DestroyRef, computed, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { Limits, PageSizes } from '../../shared/limits';
import { ApiError, PagedResult } from '../../shared/models/api-response';
import { CaseSource, CaseStatus, CaseStatusLabel, Permissions } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { CaseListItem, CaseSummary, caseStatusTone } from './case.models';

/** Summary card buckets; '' is the Total card (no filter). Matches the API's CaseStatusGroup. */
type CaseGroup = '' | 'Open' | 'PendingClient' | 'Resolved';

@Component({
  selector: 'app-case-list',
  standalone: false,
  templateUrl: './case-list.component.html',
  styleUrl: './case-list.component.css',
})
export class CaseListComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  readonly permissions = Permissions;
  readonly limits = Limits;
  readonly statuses = Object.values(CaseStatus);
  readonly sources = Object.values(CaseSource);
  readonly statusLabel = CaseStatusLabel;
  readonly statusTone = caseStatusTone;
  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly filter = signal({ page: 1, pageSize: PageSizes.cases, search: '', status: '', source: '', group: '' as CaseGroup });

  // Highlights the card matching the current filter; a single-status pick from the dropdown highlights none
  // unless it is the whole list.
  readonly activeCard = computed<CaseGroup | null>(() => {
    const f = this.filter();
    if (f.group) return f.group;
    return f.status ? null : '';
  });
  readonly result = signal<PagedResult<CaseListItem> | null>(null);
  readonly summary = signal<CaseSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.refresh();
  }

  apply(change: Partial<{ search: string; status: string; source: string; group: CaseGroup; page: number }>): void {
    this.filter.update((current) => ({ ...current, page: 1, ...change }));
    void this.loadCases();
  }

  pickGroup(group: CaseGroup): void {
    this.apply({ group, status: '' });
  }

  onSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      const search = value.trim();
      if (search !== this.filter().search) this.apply({ search });
    }, 350);
  }

  open(id: string): void {
    void this.router.navigate(['/office/cases', id]);
  }

  refresh(): void {
    void this.loadCases();
    void this.loadSummary();
  }

  private async loadCases(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.getPaged<CaseListItem>('/v1/cases', this.filter())));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load cases.');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadSummary(): Promise<void> {
    try {
      this.summary.set(await firstValueFrom(this.api.get<CaseSummary>('/v1/cases/summary')));
    } catch {
      this.summary.set(null);
    }
  }
}
