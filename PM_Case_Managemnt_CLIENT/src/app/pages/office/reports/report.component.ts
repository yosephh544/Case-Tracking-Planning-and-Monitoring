import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../shared/models/api-response';
import { OrganizationPerformanceReport, PerformanceBand } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';
import { OrgChartNode, OrgTreeNode, buildOrgTree } from '../../../shared/utils/org-tree';

@Component({
  selector: 'app-report',
  standalone: false,
  template: `
    <div class="page report-page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">Reports</p>
          <h1>Organization performance</h1>
          <p>See how every team is performing across the organogram. Performance reflects active staff availability per unit and its sub-units.</p>
        </div>
        <app-button type="button" variant="outline" [loading]="loading()" (click)="load()">
          <app-icon name="refresh" />
          Refresh
        </app-button>
      </header>

      @if (error()) {
        <app-alert type="error">{{ error() }}</app-alert>
      }

      @if (loading() && !report()) {
        <section class="panel report-loading" aria-busy="true">
          <span class="skeleton report-skel-kpi"></span>
          <span class="skeleton report-skel-line"></span>
          <span class="skeleton report-skel-line short"></span>
        </section>
      } @else if (report(); as data) {
        <section [class]="'report-overview band-' + data.overallBand" aria-labelledby="overall-title">
          <div class="report-gauge-wrap">
            <div
              class="report-gauge"
              role="img"
              [attr.aria-label]="'Overall performance ' + data.overallPerformance + ' percent, ' + bandLabel(data.overallBand)"
              [style.background]="gaugeBackground(data.overallPerformance)"
            >
              <div class="report-gauge-inner">
                <strong>{{ data.overallPerformance }}<small>%</small></strong>
                <span>Overall</span>
              </div>
            </div>
            <span [class]="'report-band-pill band-' + data.overallBand">
              <span class="band-dot" aria-hidden="true"></span>
              {{ bandLabel(data.overallBand) }}
            </span>
          </div>

          <div class="report-overview-copy">
            <p class="eyebrow">Organization-wide</p>
            <h2 id="overall-title">Overall performance is {{ data.overallPerformance }}%</h2>
            <p>
              Across {{ data.totalUnits }} {{ data.totalUnits === 1 ? 'unit' : 'units' }}, {{ data.activeUsers }} of
              {{ data.totalUsers }} {{ data.totalUsers === 1 ? 'employee is' : 'employees are' }} active.
            </p>
            <div class="report-kpis">
              <div class="report-kpi">
                <span class="kpi-dot tone-active" aria-hidden="true"></span>
                <strong>{{ data.activeUsers }}</strong>
                <small>Active</small>
              </div>
              <div class="report-kpi">
                <span class="kpi-dot tone-inactive" aria-hidden="true"></span>
                <strong>{{ data.inactiveUsers }}</strong>
                <small>Inactive</small>
              </div>
              <div class="report-kpi">
                <span class="kpi-dot tone-locked" aria-hidden="true"></span>
                <strong>{{ data.lockedUsers }}</strong>
                <small>Locked</small>
              </div>
              <div class="report-kpi">
                <span class="kpi-dot tone-units" aria-hidden="true"></span>
                <strong>{{ data.totalUnits }}</strong>
                <small>Units</small>
              </div>
            </div>
            <p class="report-updated"><app-icon name="clock" />Updated {{ data.generatedAt | date: 'mediumTime' }}</p>
          </div>

          <div class="report-legend" aria-label="Performance colour legend">
            <span class="legend-title">Performance scale</span>
            <span class="legend-item band-good"><span class="band-dot" aria-hidden="true"></span><strong>80–100%</strong> Strong</span>
            <span class="legend-item band-watch"><span class="band-dot" aria-hidden="true"></span><strong>60–79%</strong> Watch</span>
            <span class="legend-item band-risk"><span class="band-dot" aria-hidden="true"></span><strong>Below 60%</strong> Needs attention</span>
            <span class="legend-item band-empty"><span class="band-dot" aria-hidden="true"></span><strong>—</strong> No staff assigned</span>
          </div>
        </section>

        <section class="panel report-chart-panel" aria-labelledby="organogram-title">
          <div class="list-heading">
            <div class="report-panel-title">
              <span class="icon-tile tone-teal" aria-hidden="true"><app-icon name="layers" /></span>
              <div>
                <p class="eyebrow">Organogram</p>
                <h2 id="organogram-title">Unit performance map</h2>
                <p>Each card is colour coded by the performance of that unit, including every sub-unit beneath it.</p>
              </div>
            </div>
          </div>
          @if (nodes().length) {
            <app-org-chart [nodes]="nodes()" variant="performance" />
          } @else {
            <div class="empty-state">
              <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="inbox" /></span>
              <strong>No organization units yet</strong>
              <p>Add organization units to start tracking performance.</p>
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class ReportComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly report = signal<OrganizationPerformanceReport | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly nodes = computed<OrgTreeNode<OrgChartNode>[]>(() => {
    const data = this.report();
    if (!data) return [];
    const units: OrgChartNode[] = data.units.map((unit) => ({
      id: unit.id,
      parentUnitId: unit.parentUnitId,
      name: unit.name,
      unitType: unit.unitType,
      path: unit.path,
      performance: {
        score: unit.performance,
        band: unit.band,
        totalUsers: unit.totalUsers,
        activeUsers: unit.activeUsers,
        inactiveUsers: unit.inactiveUsers,
        lockedUsers: unit.lockedUsers,
      },
    }));
    return buildOrgTree(units);
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.report.set(await firstValueFrom(this.api.get<OrganizationPerformanceReport>('/v1/reports/organization-performance')));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Could not load the organization performance report.');
    } finally {
      this.loading.set(false);
    }
  }

  bandLabel(band: PerformanceBand): string {
    switch (band) {
      case 'good':
        return 'Strong';
      case 'watch':
        return 'Watch';
      case 'risk':
        return 'Needs attention';
      default:
        return 'No data';
    }
  }

  gaugeBackground(score: number): string {
    return `conic-gradient(var(--band) ${score}%, var(--surface-muted) 0)`;
  }
}
