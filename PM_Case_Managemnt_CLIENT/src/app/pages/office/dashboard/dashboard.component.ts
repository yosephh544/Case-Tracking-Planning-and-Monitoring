import { Component, OnInit, WritableSignal, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { ApiError } from '../../../shared/models/api-response';
import { DashboardSummary, OrganizationPerformanceReport, PerformanceBand } from '../../../shared/models/admin.models';
import { Permissions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { CaseQueueSummary, CaseSummary } from '../../Case/case.models';

interface HeroAction {
  label: string;
  route: string;
  icon: IconName;
  permission: string;
}

interface ChartSlice {
  label: string;
  value: number;
  percent: number;
  color: string;
  tone: string;
  note?: string;
}

interface PeopleRing {
  label: string;
  value: number;
  percent: number;
  tone: string;
}

interface BandCount {
  label: string;
  band: PerformanceBand;
  count: number;
}

interface UnitBar {
  id: string;
  name: string;
  performance: number;
  band: PerformanceBand;
}

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  readonly permissions = Permissions;
  readonly today = new Date();

  readonly greeting = computed(() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  });

  readonly people = signal<DashboardSummary | null>(null);
  readonly peopleLoading = signal(false);
  readonly peopleError = signal<string | null>(null);

  readonly cases = signal<CaseSummary | null>(null);
  readonly casesLoading = signal(false);
  readonly casesError = signal<string | null>(null);

  readonly queue = signal<CaseQueueSummary | null>(null);
  readonly queueLoading = signal(false);
  readonly queueError = signal<string | null>(null);

  readonly report = signal<OrganizationPerformanceReport | null>(null);
  readonly reportLoading = signal(false);
  readonly reportError = signal<string | null>(null);

  private readonly heroActions = computed<HeroAction[]>(() =>
    (
      [
        { label: 'Open my queue', route: '/office/cases/queue', icon: 'inbox', permission: Permissions.CaseDecide },
        { label: 'Register a new case', route: '/office/cases/new', icon: 'plus', permission: Permissions.CaseCreate },
        { label: 'View cases', route: '/office/cases', icon: 'file-text', permission: Permissions.CaseView },
        { label: 'Manage employees', route: '/office/users', icon: 'users', permission: Permissions.UserView },
        { label: 'View performance', route: '/office/reports', icon: 'activity', permission: Permissions.ReportView },
        { label: 'Organization units', route: '/office/organization', icon: 'building', permission: Permissions.OrgUnitManage },
        { label: 'Roles & permissions', route: '/office/roles', icon: 'shield-check', permission: Permissions.RoleManage },
        { label: 'Configure case types', route: '/office/config/case-types', icon: 'layers', permission: Permissions.WorkflowManage },
        { label: 'Open configuration', route: '/office/config', icon: 'briefcase', permission: Permissions.UserManage },
        { label: 'Open configuration', route: '/office/config', icon: 'message', permission: Permissions.SmsTemplateManage },
        { label: 'Organization settings', route: '/office/config/settings', icon: 'settings', permission: Permissions.TenantManage },
        { label: 'Review audit log', route: '/office/audit-log', icon: 'history', permission: Permissions.AuditView },
      ] satisfies HeroAction[]
    ).filter((item) => this.auth.hasPermission(item.permission)),
  );

  readonly primaryAction = computed<HeroAction | null>(() => this.heroActions()[0] ?? null);

  readonly secondaryAction = computed<HeroAction | null>(() => {
    const primary = this.primaryAction();
    if (!primary || primary.route === '/office/cases/new' || !this.auth.hasPermission(Permissions.CaseCreate)) return null;
    return { label: 'New case', route: '/office/cases/new', icon: 'plus', permission: Permissions.CaseCreate };
  });

  readonly queueSlices = computed<ChartSlice[]>(() => {
    const q = this.queue();
    const total = q?.total ?? 0;
    return [
      {
        label: 'New',
        value: q?.open ?? 0,
        percent: this.share(q?.open ?? 0, total),
        color: 'var(--primary)',
        tone: 'blue',
      },
      {
        label: 'In progress',
        value: q?.inProgress ?? 0,
        percent: this.share(q?.inProgress ?? 0, total),
        color: 'var(--accent-bright)',
        tone: 'teal',
      },
      {
        label: 'Returned',
        value: q?.returned ?? 0,
        percent: this.share(q?.returned ?? 0, total),
        color: 'var(--warning)',
        tone: 'amber',
      },
    ];
  });

  readonly queueDonut = computed(() => {
    const q = this.queue();
    return this.donutGradient([
      { value: q?.open ?? 0, color: 'var(--primary)' },
      { value: q?.inProgress ?? 0, color: 'var(--accent-bright)' },
      { value: q?.returned ?? 0, color: 'var(--warning)' },
    ]);
  });

  readonly caseSegments = computed<ChartSlice[]>(() => {
    const c = this.cases();
    const total = c?.total ?? 0;
    return [
      {
        label: 'Open',
        note: 'Submitted or in progress',
        value: c?.open ?? 0,
        percent: this.share(c?.open ?? 0, total),
        color: 'var(--primary)',
        tone: 'blue',
      },
      {
        label: 'Pending client',
        note: 'Waiting on the applicant',
        value: c?.pendingClient ?? 0,
        percent: this.share(c?.pendingClient ?? 0, total),
        color: 'var(--warning)',
        tone: 'amber',
      },
      {
        label: 'Resolved',
        note: 'Approved, rejected or closed',
        value: c?.resolved ?? 0,
        percent: this.share(c?.resolved ?? 0, total),
        color: 'var(--success)',
        tone: 'success',
      },
    ];
  });

  readonly peopleRings = computed<PeopleRing[]>(() => {
    const p = this.people();
    const total = p?.totalUsers ?? 0;
    return [
      {
        label: 'Active',
        value: p?.activeUsers ?? 0,
        percent: this.share(p?.activeUsers ?? 0, total),
        tone: 'success',
      },
      {
        label: 'Inactive',
        value: p?.inactiveUsers ?? 0,
        percent: this.share(p?.inactiveUsers ?? 0, total),
        tone: 'amber',
      },
      {
        label: 'Locked',
        value: p?.lockedUsers ?? 0,
        percent: this.share(p?.lockedUsers ?? 0, total),
        tone: 'danger',
      },
    ];
  });

  readonly bandCounts = computed<BandCount[]>(() => {
    const units = this.report()?.units ?? [];
    return [
      { label: 'Strong', band: 'good', count: units.filter((u) => u.band === 'good').length },
      { label: 'Watch', band: 'watch', count: units.filter((u) => u.band === 'watch').length },
      { label: 'Needs attention', band: 'risk', count: units.filter((u) => u.band === 'risk').length },
      { label: 'No data', band: 'empty', count: units.filter((u) => u.band === 'empty').length },
    ];
  });

  readonly bandAria = computed(
    () => 'Units by performance band: ' + this.bandCounts().map((b) => `${b.count} ${b.label}`).join(', '),
  );

  readonly unitBars = computed<UnitBar[]>(() => {
    const units = this.report()?.units ?? [];
    return units
      .filter((u) => u.band !== 'empty')
      .sort((a, b) => a.performance - b.performance)
      .slice(0, 6)
      .map((u) => ({
        id: u.id,
        name: u.name,
        performance: Math.max(0, Math.min(100, u.performance)),
        band: u.band,
      }));
  });

  readonly hiddenUnits = computed(() => {
    const scored = (this.report()?.units ?? []).filter((u) => u.band !== 'empty').length;
    return Math.max(0, scored - this.unitBars().length);
  });

  ngOnInit(): void {
    if (this.auth.hasPermission(Permissions.CaseDecide)) void this.loadQueue();
    if (this.auth.hasPermission(Permissions.CaseView)) void this.loadCases();
    if (this.auth.hasPermission(Permissions.UserView)) void this.loadPeople();
    if (this.auth.hasPermission(Permissions.ReportView)) void this.loadReport();
  }

  ratio(value: number | undefined, total: number | undefined): number {
    if (!total || value === undefined) return 0;
    return Math.max(0, Math.min(1, value / total));
  }

  share(value: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.round((value / total) * 100);
  }

  gaugeBackground(score: number | undefined): string {
    const value = Math.max(0, Math.min(100, score ?? 0));
    return `conic-gradient(var(--band) ${value}%, var(--surface-muted) 0)`;
  }

  ringBackground(percent: number): string {
    const value = Math.max(0, Math.min(100, percent));
    return `conic-gradient(var(--ring) ${value}%, var(--surface-muted) 0)`;
  }

  bandLabel(band: PerformanceBand | undefined): string {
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

  private donutGradient(parts: { value: number; color: string }[]): string {
    const total = parts.reduce((sum, part) => sum + part.value, 0);
    if (total <= 0) return 'conic-gradient(var(--surface-muted) 0 100%)';
    let cursor = 0;
    const stops = parts
      .filter((part) => part.value > 0)
      .map((part) => {
        const start = cursor;
        cursor += (part.value / total) * 100;
        return `${part.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
      });
    return `conic-gradient(${stops.join(', ')})`;
  }

  private loadQueue(): Promise<void> {
    return this.load('/v1/cases/queue/summary', this.queue, this.queueLoading, this.queueError, 'Could not load your queue.');
  }

  private loadCases(): Promise<void> {
    return this.load('/v1/cases/summary', this.cases, this.casesLoading, this.casesError, 'Could not load the case overview.');
  }

  private loadPeople(): Promise<void> {
    return this.load('/v1/users/summary', this.people, this.peopleLoading, this.peopleError, 'Could not load the people overview.');
  }

  private loadReport(): Promise<void> {
    return this.load(
      '/v1/reports/organization-performance',
      this.report,
      this.reportLoading,
      this.reportError,
      'Could not load the organization performance report.',
    );
  }

  private async load<T>(
    url: string,
    data: WritableSignal<T | null>,
    loading: WritableSignal<boolean>,
    error: WritableSignal<string | null>,
    fallback: string,
  ): Promise<void> {
    loading.set(true);
    error.set(null);
    try {
      data.set(await firstValueFrom(this.api.get<T>(url)));
    } catch (e) {
      error.set(e instanceof ApiError ? e.message : fallback);
    } finally {
      loading.set(false);
    }
  }
}
