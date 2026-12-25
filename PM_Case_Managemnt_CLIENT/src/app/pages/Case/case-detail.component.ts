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
  templateUrl: './case-detail.component.html',
  styleUrl: './case-detail.component.css',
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
