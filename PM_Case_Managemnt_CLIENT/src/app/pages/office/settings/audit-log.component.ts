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
          <p class="eyebrow">Configuration</p>
          <h1>Audit log</h1>
          <p>Every change to employees, roles, units and settings. Entries can't be edited or deleted.</p>
        </div>
        <span class="readonly-chip"><app-icon name="lock" />Read-only trail</span>
      </header>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      <section class="panel filter-panel" aria-label="Audit log filters">
        <form class="filter-grid" role="search" (submit)="$event.preventDefault(); apply({ search: term.value.trim() })">
          <label class="field filter-search">
            <span class="field-label">Search</span>
            <div class="search-box">
              <app-icon name="search" />
              <input #term id="a-search" class="input" type="search" placeholder="Person or record id" [attr.maxlength]="limits.search" />
            </div>
          </label>
          <label class="field">
            <span class="field-label">Record type</span>
            <select id="a-type" class="input" (change)="apply({ entityType: $any($event.target).value })">
              <option value="">All record types</option>
              @for (t of entityTypes(); track t) {
                <option [value]="t">{{ t }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span class="field-label">From</span>
            <input id="a-from" class="input" type="date" (change)="apply({ from: $any($event.target).value })" />
          </label>
          <label class="field">
            <span class="field-label">To</span>
            <input id="a-to" class="input" type="date" (change)="apply({ to: $any($event.target).value })" />
          </label>
          <div class="filter-action">
            <app-button variant="outline" type="submit" [block]="true">
              <app-icon name="filter" />
              Apply filters
            </app-button>
          </div>
        </form>
      </section>

      <section class="panel">
        <div class="list-heading">
          <div class="heading-with-icon">
            <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="history" /></span>
            <div>
              <h2>Recorded activity</h2>
              @if (result(); as r) {
                <p>{{ r.totalCount }} {{ r.totalCount === 1 ? 'entry' : 'entries' }} found</p>
              } @else {
                <p>Loading recorded activity…</p>
              }
            </div>
          </div>
        </div>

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
              @if (loading()) {
                @for (row of skeletonRows; track row) {
                  <tr aria-hidden="true">
                    <td><span class="skeleton skeleton-line w-when"></span></td>
                    <td>
                      <div class="who-cell">
                        <span class="skeleton avatar-skel"></span>
                        <div class="skeleton-lines">
                          <span class="skeleton skeleton-line w-name"></span>
                          <span class="skeleton skeleton-line w-ip"></span>
                        </div>
                      </div>
                    </td>
                    <td><span class="skeleton skeleton-line w-pill"></span></td>
                    <td>
                      <div class="skeleton-lines">
                        <span class="skeleton skeleton-line w-entity"></span>
                        <span class="skeleton skeleton-line w-id"></span>
                      </div>
                    </td>
                    <td><span class="skeleton skeleton-line w-btn"></span></td>
                  </tr>
                }
              } @else {
                @for (a of result()?.items; track a.id) {
                  <tr [class.is-open]="open() === a.id">
                    <td class="when">
                      <span class="date-cell">
                        <app-icon name="clock" />
                        {{ a.createdAt | date: 'medium' }}
                      </span>
                    </td>
                    <td>
                      <div class="who-cell">
                        @if (a.actorName) {
                          <span class="avatar" aria-hidden="true">{{ initials(a.actorName) }}</span>
                        } @else {
                          <span class="avatar avatar-system" aria-hidden="true"><app-icon name="bolt" /></span>
                        }
                        <div class="who-copy">
                          <span class="primary-text">{{ a.actorName ?? 'System' }}</span>
                          @if (a.ipAddress) {
                            <span class="secondary-text">{{ a.ipAddress }}</span>
                          }
                        </div>
                      </div>
                    </td>
                    <td>
                      <span [class]="'status action-pill ' + actionTone(a.action)">
                        <span class="status-dot"></span>{{ a.action }}
                      </span>
                    </td>
                    <td>
                      <div class="record-cell">
                        <span class="primary-text">{{ a.entityType }}</span>
                        <code class="entity-id">{{ a.entityId }}</code>
                      </div>
                    </td>
                    <td class="changes-cell">
                      @if (a.changes) {
                        <button
                          type="button"
                          class="table-action change-toggle"
                          [attr.aria-expanded]="open() === a.id"
                          [attr.aria-controls]="'changes-' + a.id"
                          (click)="open.set(open() === a.id ? null : a.id)"
                        >
                          <app-icon [name]="open() === a.id ? 'chevron-up' : 'chevron-down'" />
                          {{ open() === a.id ? 'Hide' : 'Show' }}
                        </button>
                      } @else {
                        <span class="secondary-text">No details</span>
                      }
                    </td>
                  </tr>
                  @if (open() === a.id) {
                    <tr class="changes-row" [id]="'changes-' + a.id">
                      <td colspan="5">
                        <div class="changes-box">
                          <div class="changes-head">
                            <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="file-text" /></span>
                            <div>
                              <strong>Change details</strong>
                              <span>{{ a.action }} · {{ a.entityType }}</span>
                            </div>
                          </div>
                          <pre tabindex="0">{{ pretty(a.changes) }}</pre>
                        </div>
                      </td>
                    </tr>
                  }
                } @empty {
                  <tr>
                    <td colspan="5" class="empty-row">
                      <div class="empty-state">
                        <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="inbox" /></span>
                        <strong>No entries found</strong>
                        <p>Try a different search term, record type, or date range.</p>
                      </div>
                    </td>
                  </tr>
                }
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
  styles: `
    .readonly-chip {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 0.35rem;
      padding: 0.4rem 0.8rem;
      border: 1px solid var(--border);
      border-radius: 999px;
      background: var(--surface);
      color: var(--text-secondary);
      font-size: 0.76rem;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: var(--shadow-xs);
    }

    .readonly-chip app-icon {
      color: var(--accent);
      font-size: 15px;
    }

    .filter-panel {
      padding: 1rem 1.15rem;
    }

    .filter-grid {
      display: grid;
      grid-template-columns: minmax(12rem, 1.6fr) repeat(3, minmax(8rem, 1fr)) auto;
      align-items: end;
      gap: 0.75rem;
    }

    .filter-grid .input {
      min-height: 44px;
      font-size: 0.88rem;
    }

    .filter-action app-button {
      display: block;
      width: 100%;
    }

    .heading-with-icon {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 0.8rem;
    }

    .heading-with-icon > div {
      min-width: 0;
    }

    td {
      vertical-align: middle;
    }

    .date-cell {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      color: var(--text-secondary);
      font-size: 0.82rem;
    }

    .date-cell app-icon {
      color: var(--muted);
      font-size: 15px;
      flex: 0 0 auto;
    }

    .when {
      white-space: normal;
      max-width: 11rem;
    }

    .who-cell {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .avatar {
      display: grid;
      width: 34px;
      height: 34px;
      flex: 0 0 34px;
      place-items: center;
      border-radius: 10px;
      background: linear-gradient(145deg, var(--primary-soft), var(--accent-soft));
      color: var(--primary-strong);
      font-size: 0.72rem;
      font-weight: 800;
    }

    .avatar-system {
      background: var(--surface-muted);
      color: var(--text-secondary);
      font-size: 16px;
    }

    .who-copy,
    .record-cell {
      display: grid;
      min-width: 0;
      gap: 0.15rem;
      white-space: normal;
    }

    .primary-text {
      color: var(--text);
      font-size: 0.84rem;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .secondary-text {
      color: var(--muted);
      font-size: 0.74rem;
      overflow-wrap: anywhere;
    }

    .action-pill {
      white-space: nowrap;
    }

    .entity-id {
      justify-self: start;
      max-width: 12rem;
      overflow-wrap: anywhere;
    }

    .changes-cell {
      text-align: right;
    }

    .change-toggle app-icon {
      font-size: 15px;
      transition: transform var(--t-fast) var(--ease-out);
    }

    tr.is-open {
      background: var(--primary-softer);
    }

    tr.is-open > td {
      border-bottom-color: transparent;
    }

    .changes-row > td {
      padding: 0 1rem 1rem;
      background: var(--primary-softer);
      white-space: normal;
    }

    .changes-box {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--surface);
      animation: panel-in var(--t-base) var(--ease-out) both;
    }

    .changes-head {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.65rem 0.8rem;
      border-bottom: 1px solid var(--border);
      background: var(--surface-soft);
    }

    .changes-head .icon-tile {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      font-size: 16px;
    }

    .changes-head strong {
      display: block;
      color: var(--text);
      font-size: 0.8rem;
    }

    .changes-head span {
      color: var(--muted);
      font-size: 0.72rem;
    }

    pre {
      max-height: 22rem;
      margin: 0;
      padding: 0.85rem 0.95rem;
      overflow: auto;
      color: #1c3554;
      font-family: var(--font-mono);
      font-size: 0.76rem;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .avatar-skel {
      width: 34px;
      height: 34px;
      flex: 0 0 34px;
      border-radius: 10px;
    }

    .skeleton-lines {
      display: grid;
      gap: 0.35rem;
    }

    .w-when { width: 6.5rem; }
    .w-name { width: 5.5rem; }
    .w-ip { width: 4.5rem; }
    .w-pill { width: 4rem; }
    .w-entity { width: 6rem; }
    .w-id { width: 4.5rem; }
    .w-btn { width: 4rem; }

    @media (max-width: 1080px) {
      .filter-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .filter-search,
      .filter-action {
        grid-column: span 2;
      }
    }

    @media (max-width: 640px) {
      .filter-grid {
        grid-template-columns: 1fr;
      }

      .filter-search,
      .filter-action {
        grid-column: auto;
      }

      .changes-cell {
        text-align: left;
      }
    }
  `,
})
export class AuditLogComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3, 4, 5, 6];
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

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.slice(0, 2).map((part) => part[0]).join('') || '?').toUpperCase();
  }

  actionTone(action: string): string {
    const normalized = action.toLowerCase();
    if (normalized.includes('add') || normalized.includes('creat')) return 'status-active';
    if (normalized.includes('delet') || normalized.includes('remov')) return 'status-danger';
    if (normalized.includes('lock')) return 'status-locked';
    return 'status-info';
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
