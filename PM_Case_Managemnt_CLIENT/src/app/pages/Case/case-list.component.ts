import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { Limits, PageSizes } from '../../shared/limits';
import { ApiError, PagedResult } from '../../shared/models/api-response';
import { CaseSource, CaseStatus, CaseStatusLabel, Permissions } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { CaseListItem, CaseSummary, caseStatusTone } from './case.models';

@Component({
  selector: 'app-case-list',
  standalone: false,
  templateUrl: './case-list.component.html',
  styleUrl: './case-list.component.css',
})
export class CaseListComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly permissions = Permissions;
  readonly limits = Limits;
  readonly statuses = Object.values(CaseStatus);
  readonly sources = Object.values(CaseSource);
  readonly statusLabel = CaseStatusLabel;
  readonly statusTone = caseStatusTone;
  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly filter = signal({ page: 1, pageSize: PageSizes.cases, search: '', status: '', source: '' });
  readonly result = signal<PagedResult<CaseListItem> | null>(null);
  readonly summary = signal<CaseSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.refresh();
  }

  apply(change: Partial<{ search: string; status: string; source: string; page: number }>): void {
    this.filter.update((current) => ({ ...current, page: 1, ...change }));
    void this.loadCases();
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
