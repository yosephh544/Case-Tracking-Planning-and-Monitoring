import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Limits, PageSizes } from '../../shared/limits';
import { ApiError, PagedResult } from '../../shared/models/api-response';
import { SubcaseAction, SubcaseStatus } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import {
  CaseQueueItem,
  CaseQueueSummary,
  SubcaseStatusLabel,
  formatMinutes,
  formatSpent,
  phaseTime,
  subcaseStatusTone,
} from './case.models';
import { SubcaseActionsService } from './subcase-actions.service';

type QuickFilter = 'all' | 'overdue' | `${SubcaseStatus}`;

@Component({
  selector: 'app-case-queue',
  standalone: false,
  templateUrl: './case-queue.component.html',
  styleUrl: './case-queue.component.css',
})
export class CaseQueueComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly limits = Limits;
  readonly statusLabel = SubcaseStatusLabel;
  readonly statusTone = subcaseStatusTone;
  readonly phaseTime = phaseTime;
  readonly formatSpent = formatSpent;
  readonly formatMinutes = formatMinutes;
  // Ticks so running phase timers move while the queue is open.
  readonly now = signal(Date.now());

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }
  readonly statuses = [SubcaseStatus.Open, SubcaseStatus.InProgress, SubcaseStatus.Returned];
  readonly skeletonRows = [1, 2, 3, 4, 5];

  readonly filter = signal({ page: 1, pageSize: PageSizes.cases, search: '', status: '', overdueOnly: false, assignedToMe: false });
  readonly result = signal<PagedResult<CaseQueueItem> | null>(null);
  readonly summary = signal<CaseQueueSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly acting = signal<string | null>(null);
  readonly actions = inject(SubcaseActionsService);

  ngOnInit(): void {
    this.refresh();
  }

  quick(): QuickFilter {
    const f = this.filter();
    if (f.overdueOnly) return 'overdue';
    return (f.status as QuickFilter) || 'all';
  }

  setQuick(q: QuickFilter): void {
    this.apply(
      q === 'overdue'
        ? { status: '', overdueOnly: true }
        : { status: q === 'all' ? '' : q, overdueOnly: false },
    );
  }

  apply(change: Partial<{ search: string; status: string; overdueOnly: boolean; assignedToMe: boolean; page: number }>): void {
    this.filter.update((current) => ({ ...current, page: 1, ...change }));
    void this.loadQueue();
  }

  toggleMine(): void {
    this.apply({ assignedToMe: !this.filter().assignedToMe });
  }

  // Start keeps the row in place (now In progress) so the list does not jump; approve, reject and
  // return move the case on, so the queue and counts reload.
  async act(q: CaseQueueItem, action: SubcaseAction): Promise<void> {
    this.acting.set(q.subcaseId + action);
    this.error.set(null);
    try {
      const outcome = await this.actions.run(
        { caseId: q.caseId, caseNumber: q.caseNumber, subcaseId: q.subcaseId, subcaseName: q.subcaseName, rowVersion: q.rowVersion },
        action,
      );
      if (outcome.done && action === SubcaseAction.Start) {
        const updated = outcome.detail.subcases.find((s) => s.id === q.subcaseId);
        this.result.update((r) =>
          r && {
            ...r,
            items: r.items.map((item) =>
              item.subcaseId === q.subcaseId && updated
                ? {
                    ...item,
                    status: updated.status,
                    rowVersion: updated.rowVersion,
                    assignedUserName: updated.assignedUserName,
                    allowedActions: updated.allowedActions,
                  }
                : item,
            ),
          },
        );
        void this.loadSummary();
      } else if (outcome.done) {
        this.refresh();
      } else if (outcome.error) {
        this.error.set(`${q.caseNumber}: ${outcome.error}`);
        // Someone else may have acted on it; show the current state.
        void this.loadQueue();
      }
    } finally {
      this.acting.set(null);
    }
  }

  refresh(): void {
    void this.loadQueue();
    void this.loadSummary();
  }

  private async loadQueue(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.getPaged<CaseQueueItem>('/v1/cases/queue', this.filter())));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load your queue.');
    } finally {
      this.loading.set(false);
    }
  }

  private async loadSummary(): Promise<void> {
    try {
      this.summary.set(await firstValueFrom(this.api.get<CaseQueueSummary>('/v1/cases/queue/summary')));
    } catch {
      this.summary.set(null);
    }
  }
}
