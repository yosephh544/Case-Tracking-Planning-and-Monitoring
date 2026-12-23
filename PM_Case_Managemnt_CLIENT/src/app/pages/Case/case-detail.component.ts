import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, map, distinctUntilChanged } from 'rxjs';
import { ApiError } from '../../shared/models/api-response';
import { CaseStatusLabel } from '../../shared/models/enums';
import { ApiService } from '../../shared/services/api.service';
import { CaseDetail, caseStatusTone } from './case.models';

@Component({
  selector: 'app-case-detail',
  standalone: false,
  template: `
    <div class="page">
      <div class="back-row">
        <a class="table-action" routerLink="/office/cases">
          <app-icon name="arrow-left" />
          Back to cases
        </a>
      </div>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      @if (loading()) {
        <section class="panel" aria-busy="true">
          <span class="skeleton skeleton-line w-lg"></span>
          <span class="skeleton skeleton-line w-md"></span>
        </section>
      } @else if (record(); as c) {
        <header class="page-heading">
          <div>
            <p class="eyebrow">{{ c.caseNumber }}</p>
            <h1>{{ c.title }}</h1>
            <p>Submitted {{ c.createdAt | date: 'medium' }}</p>
          </div>
          <span [class]="'status ' + statusTone(c.status)">
            <span class="status-dot"></span>{{ statusLabel[c.status] }}
          </span>
        </header>

        <section class="panel detail-grid" aria-label="Case metadata">
          <div>
            <span class="meta-label">Source</span>
            <strong>{{ c.source }}</strong>
          </div>
          <div>
            <span class="meta-label">Applicant</span>
            <strong>{{ c.clientName ?? 'Internal' }}</strong>
          </div>
          <div>
            <span class="meta-label">Due date</span>
            <strong>{{ c.dueAt ? (c.dueAt | date: 'mediumDate') : 'Not set' }}</strong>
          </div>
          <div>
            <span class="meta-label">Last updated</span>
            <strong>{{ c.updatedAt ? (c.updatedAt | date: 'medium') : '—' }}</strong>
          </div>
        </section>

        <section class="panel">
          <div class="empty-state">
            <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="layers" /></span>
            <strong>Case workspace skeleton</strong>
            <p>Routing, subcases, attachments, appointments, messages, and case history will be added here step by step.</p>
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .back-row {
      margin-bottom: -0.35rem;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 1rem;
    }

    .detail-grid > div {
      display: grid;
      gap: 0.2rem;
    }

    .meta-label {
      color: var(--muted);
      font-size: 0.78rem;
      font-weight: 650;
    }

    .w-md { width: 10rem; margin-top: 0.5rem; }
    .w-lg { width: 18rem; }

    @media (max-width: 800px) {
      .detail-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 520px) {
      .detail-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class CaseDetailComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  readonly statusLabel = CaseStatusLabel;
  readonly statusTone = caseStatusTone;
  readonly record = signal<CaseDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((id) => {
        if (id) void this.load(id);
      });
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.record.set(null);
    try {
      this.record.set(await firstValueFrom(this.api.get<CaseDetail>(`/v1/cases/${encodeURIComponent(id)}`)));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load case details.');
    } finally {
      this.loading.set(false);
    }
  }
}
