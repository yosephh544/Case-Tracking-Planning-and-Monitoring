import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { CaseStatus, CaseStatusLabel } from '../../../shared/models/enums';

@Component({
  selector: 'app-case-status',
  standalone: false,
  template: `
    @if (publicAccess.currentCase(); as c) {
      <section class="auth-card card" aria-labelledby="case-title">
        <p class="muted case-no">Case #{{ c.caseNumber }}</p>
        <h1 id="case-title">{{ c.title }}</h1>
        <dl class="facts">
          <div>
            <dt>Status</dt>
            <dd><span class="badge" [class.badge-success]="isDone(c.status)" [class.badge-warning]="c.status === waiting">{{ label[c.status] }}</span></dd>
          </div>
          <div>
            <dt>Submitted</dt>
            <dd>{{ c.submittedAt | date: 'mediumDate' }}</dd>
          </div>
          @if (c.dueAt) {
            <div>
              <dt>Expected by</dt>
              <dd>{{ c.dueAt | date: 'mediumDate' }}</dd>
            </div>
          }
        </dl>
        <app-button variant="outline" (click)="done()">Track another case</app-button>
      </section>
    }
  `,
  styleUrls: ['../../auth-page.css'],
  styles: `
    .case-no { margin: 0 0 0.35rem; font-weight: 600; }
    .facts { display: grid; gap: 0.9rem; margin: 1.5rem 0; padding: 1.25rem; background: var(--surface-muted); border: 1px solid #e5e9f0; border-radius: 12px; }
    .facts div { display: flex; justify-content: space-between; gap: 1rem; }
    dt { color: var(--muted); }
    dd { margin: 0; font-weight: 600; }
  `,
})
export class CaseStatusComponent {
  readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);
  readonly label = CaseStatusLabel;
  readonly waiting = CaseStatus.PendingClient;

  isDone(s: CaseStatus): boolean {
    return s === CaseStatus.Approved || s === CaseStatus.Completed;
  }

  done(): void {
    this.publicAccess.clear();
    void this.router.navigate(['/track']);
  }
}
