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
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Case management</p>
          <h1>Cases</h1>
          <p>Browse registered cases across your organization. Workflow actions and routing will be added module by module.</p>
        </div>
        @if (auth.hasPermission(permissions.CaseCreate)) {
          <a class="primary-link" routerLink="/office/cases/new">
            <app-icon name="plus" />
            New case
          </a>
        }
      </header>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      <section class="summary-grid" aria-label="Case summary" [attr.aria-busy]="loading()">
        <article class="panel summary-card">
          <span class="summary-label">Total cases</span>
          <strong>{{ summary()?.total ?? 0 }}</strong>
        </article>
        <article class="panel summary-card">
          <span class="summary-label">Open</span>
          <strong>{{ summary()?.open ?? 0 }}</strong>
        </article>
        <article class="panel summary-card">
          <span class="summary-label">Pending client</span>
          <strong>{{ summary()?.pendingClient ?? 0 }}</strong>
        </article>
        <article class="panel summary-card">
          <span class="summary-label">Resolved</span>
          <strong>{{ summary()?.resolved ?? 0 }}</strong>
        </article>
      </section>

      <section class="panel filter-panel" aria-label="Case filters">
        <form class="filter-grid" role="search" (submit)="$event.preventDefault(); apply({ search: term.value.trim() })">
          <label class="field filter-search">
            <span class="field-label">Search</span>
            <div class="search-box">
              <app-icon name="search" />
              <input
                #term
                id="c-search"
                class="input"
                type="search"
                placeholder="Case number, title, or applicant"
                [attr.maxlength]="limits.search"
              />
            </div>
          </label>
          <label class="field">
            <span class="field-label">Status</span>
            <select id="c-status" class="input" (change)="apply({ status: $any($event.target).value })">
              <option value="">All statuses</option>
              @for (s of statuses; track s) {
                <option [value]="s">{{ statusLabel[s] }}</option>
              }
            </select>
          </label>
          <label class="field">
            <span class="field-label">Source</span>
            <select id="c-source" class="input" (change)="apply({ source: $any($event.target).value })">
              <option value="">All sources</option>
              @for (src of sources; track src) {
                <option [value]="src">{{ src }}</option>
              }
            </select>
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
            <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="file-text" /></span>
            <div>
              <h2>Case register</h2>
              @if (result(); as r) {
                <p>{{ r.totalCount }} {{ r.totalCount === 1 ? 'case' : 'cases' }} found</p>
              } @else {
                <p>Loading cases…</p>
              }
            </div>
          </div>
          <app-button variant="outline" type="button" [loading]="loading()" (click)="refresh()">
            <app-icon name="refresh" />
            Refresh
          </app-button>
        </div>

        <div class="table-wrap" [attr.aria-busy]="loading()">
          <table>
            <thead>
              <tr>
                <th scope="col">Case number</th>
                <th scope="col">Title</th>
                <th scope="col">Applicant</th>
                <th scope="col">Source</th>
                <th scope="col">Status</th>
                <th scope="col">Submitted</th>
                <th scope="col">Due</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                @for (row of skeletonRows; track row) {
                  <tr aria-hidden="true">
                    <td><span class="skeleton skeleton-line w-md"></span></td>
                    <td><span class="skeleton skeleton-line w-lg"></span></td>
                    <td><span class="skeleton skeleton-line w-md"></span></td>
                    <td><span class="skeleton skeleton-line w-sm"></span></td>
                    <td><span class="skeleton skeleton-line w-sm"></span></td>
                    <td><span class="skeleton skeleton-line w-sm"></span></td>
                    <td><span class="skeleton skeleton-line w-sm"></span></td>
                    <td><span class="skeleton skeleton-line w-sm"></span></td>
                  </tr>
                }
              } @else {
                @for (c of result()?.items; track c.id) {
                  <tr>
                    <td><code>{{ c.caseNumber }}</code></td>
                    <td class="title-cell">{{ c.title }}</td>
                    <td>{{ c.clientName ?? 'Internal' }}</td>
                    <td><span class="badge">{{ c.source }}</span></td>
                    <td>
                      <span [class]="'status ' + statusTone(c.status)">
                        <span class="status-dot"></span>{{ statusLabel[c.status] }}
                      </span>
                    </td>
                    <td>{{ c.createdAt | date: 'mediumDate' }}</td>
                    <td>{{ c.dueAt ? (c.dueAt | date: 'mediumDate') : '—' }}</td>
                    <td>
                      <a class="table-action" [routerLink]="['/office/cases', c.id]">View</a>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="8">
                      <div class="empty-state">
                        <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="inbox" /></span>
                        <strong>No cases found</strong>
                        <p>Adjust your filters or register a case once case intake is configured.</p>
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
    .primary-link {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      gap: 0.45rem;
      padding: 0 1rem;
      border-radius: 12px;
      background: var(--primary);
      color: #fff;
      font-size: 0.9rem;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
      box-shadow: var(--shadow-primary);
    }

    .primary-link:hover {
      background: var(--primary-strong);
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
    }

    .summary-card {
      display: grid;
      gap: 0.25rem;
      padding: 1rem 1.15rem;
    }

    .summary-label {
      color: var(--muted);
      font-size: 0.8rem;
      font-weight: 650;
    }

    .summary-card strong {
      color: var(--text);
      font-size: 1.7rem;
      letter-spacing: -0.04em;
    }

    .filter-panel {
      padding: 1rem 1.15rem;
    }

    .filter-grid {
      display: grid;
      grid-template-columns: minmax(12rem, 1.8fr) repeat(2, minmax(9rem, 1fr)) auto;
      align-items: end;
      gap: 0.75rem;
    }

    .filter-grid .input {
      min-height: 44px;
      font-size: 0.88rem;
    }

    .heading-with-icon {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 0.8rem;
    }

    .title-cell {
      max-width: 18rem;
      font-weight: 650;
      white-space: normal;
    }

    .w-sm { width: 4.5rem; }
    .w-md { width: 7rem; }
    .w-lg { width: 11rem; }

    @media (max-width: 960px) {
      .summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .filter-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .filter-search,
      .filter-action {
        grid-column: span 2;
      }
    }

    @media (max-width: 600px) {
      .summary-grid,
      .filter-grid {
        grid-template-columns: 1fr;
      }

      .filter-search,
      .filter-action {
        grid-column: auto;
      }
    }
  `,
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
