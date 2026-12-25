import { Component, OnInit, computed, inject, signal, ViewEncapsulation } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '../../../shared/models/api-response';
import { OrganizationPerformanceReport, PerformanceBand } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';
import { OrgChartNode, OrgTreeNode, buildOrgTree } from '../../../shared/utils/org-tree';

@Component({
  selector: 'app-report',
  standalone: false,
  templateUrl: './report.component.html',
  styleUrl: './report.component.css',
  encapsulation: ViewEncapsulation.None,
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
