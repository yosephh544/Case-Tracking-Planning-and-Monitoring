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
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.css',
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
