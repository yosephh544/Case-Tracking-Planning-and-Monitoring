import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Limits, PageSizes } from '../../../shared/limits';
import { ApiError, PagedResult } from '../../../shared/models/api-response';
import { AuditLogEntry } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

// FR-08: read-only view of the append-only audit trail.
@Component({
  selector: 'app-audit-log',
  standalone: false,
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <span class="eyebrow">CONFIGURATION</span>
          <h1>Audit log</h1>
          <p>Every change to employees, roles, units and settings. Entries can't be edited or deleted.</p>
        </div>
      </header>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      <section class="panel">
        <form class="filters" role="search" (submit)="$event.preventDefault(); apply({ search: term.value.trim() })">
          <label class="sr-only" for="a-search">Search by person or record id</label>
          <input #term id="a-search" class="input" type="search" placeholder="Search person or record id" [attr.maxlength]="limits.search" />
          <label class="sr-only" for="a-type">Record type</label>
          <select id="a-type" class="input" (change)="apply({ entityType: $any($event.target).value })">
            <option value="">All record types</option>
            @for (t of entityTypes(); track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
          <label class="sr-only" for="a-from">From</label>
          <input id="a-from" class="input" type="date" (change)="apply({ from: $any($event.target).value })" />
          <label class="sr-only" for="a-to">To</label>
          <input id="a-to" class="input" type="date" (change)="apply({ to: $any($event.target).value })" />
          <button class="secondary-button" type="submit">Search</button>
        </form>

        <div class="table-wrap" [attr.aria-busy]="loading()">
          <table>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">Action</th>
                <th scope="col">Record</th>
                <th scope="col">Changes</th>
              </tr>
            </thead>
            <tbody>
              @for (a of result()?.items; track a.id) {
                <tr>
                  <td class="when">{{ a.createdAt | date: 'medium' }}</td>
                  <td>
                    <span class="employee-name">{{ a.actorName ?? 'System' }}</span>
                    <span class="employee-email">{{ a.ipAddress }}</span>
                  </td>
                  <td>
                    <span class="status" [class.status-active]="a.action === 'Added'" [class.status-locked]="a.action === 'Deleted'">{{ a.action }}</span>
                  </td>
                  <td>
                    <span class="employee-name">{{ a.entityType }}</span>
                    <span class="employee-email">{{ a.entityId }}</span>
                  </td>
                  <td>
                    <button type="button" class="table-action" (click)="open.set(open() === a.id ? null : a.id)" [attr.aria-expanded]="open() === a.id">
                      {{ open() === a.id ? 'Hide' : 'Show' }}
                    </button>
                    @if (open() === a.id) {
                      <pre>{{ pretty(a.changes) }}</pre>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="empty-row">{{ loading() ? 'Loading…' : 'No entries found.' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (result(); as r) {
          <app-pagination [page]="r.page" [pageSize]="r.pageSize" [totalCount]="r.totalCount" (pageChange)="apply({ page: $event })" />
        }
      </section>
    </div>
  `,
  styleUrls: ['../admin-page.css'],
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-bottom: 1rem; }
    .filters .input { width: auto; min-width: 10rem; height: 2.6rem; }
    pre { margin: 0.4rem 0 0; max-width: 40rem; white-space: pre-wrap; word-break: break-word; font-size: 0.8rem; background: #f5f7fa; padding: 0.6rem; border-radius: 8px; }
    td { vertical-align: top; }
    .when { white-space: nowrap; }
  `,
})
export class AuditLogComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly limits = Limits;
  readonly entityTypes = signal<string[]>([]);
  readonly filter = signal({ page: 1, pageSize: PageSizes.auditLog, search: '', entityType: '', from: '', to: '' });
  readonly result = signal<PagedResult<AuditLogEntry> | null>(null);
  readonly open = signal<number | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
    void this.loadEntityTypes();
  }

  apply(change: Partial<{ search: string; entityType: string; from: string; to: string; page: number }>): void {
    this.filter.update((f) => ({ ...f, page: 1, ...change }));
    void this.load();
  }

  pretty(json: string | null): string {
    if (!json) return '';
    try {
      return JSON.stringify(JSON.parse(json), null, 2);
    } catch {
      return json;
    }
  }

  // The log still works without the filter options, so a failure here only leaves "All record types".
  private async loadEntityTypes(): Promise<void> {
    try {
      this.entityTypes.set(await firstValueFrom(this.api.get<string[]>('/v1/admin/audit-logs/entity-types')));
    } catch {
      this.entityTypes.set([]);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const f = this.filter();
      // Dates from the pickers are local days; send them as UTC instants, with "to" inclusive of that day.
      const from = f.from ? new Date(`${f.from}T00:00:00`).toISOString() : '';
      const end = new Date(`${f.to}T00:00:00`);
      end.setDate(end.getDate() + 1);
      const to = f.to ? end.toISOString() : '';
      this.result.set(await firstValueFrom(this.api.getPaged<AuditLogEntry>('/v1/admin/audit-logs', { ...f, from, to })));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load the audit log.');
    } finally {
      this.loading.set(false);
    }
  }
}
