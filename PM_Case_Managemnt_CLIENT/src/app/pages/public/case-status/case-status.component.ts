import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { CaseStatus, CaseStatusLabel } from '../../../shared/models/enums';

@Component({
  selector: 'app-case-status',
  standalone: false,
  template: `
    @if (publicAccess.currentCase(); as c) {
      <section class="status-card card" aria-labelledby="case-title">
        <header class="case-head">
          <div class="case-title-block">
            <p class="eyebrow"><app-icon name="file-text" />Case status</p>
            <span class="case-no"><app-icon name="hash" />{{ c.caseNumber }}</span>
            <h1 id="case-title">{{ c.title }}</h1>
          </div>
          <span [class]="'status ' + pillClass(c.status)">
            <app-icon [name]="statusIcon(c.status)" />{{ label[c.status] }}
          </span>
        </header>

        <div [class]="'status-banner tone-' + tone(c.status)">
          <span class="banner-icon" aria-hidden="true"><app-icon [name]="statusIcon(c.status)" /></span>
          <div>
            <strong>{{ label[c.status] }}</strong>
            <p>{{ helper(c.status) }}</p>
          </div>
        </div>

        <ol class="timeline" aria-label="Case progress">
          @for (step of steps; track step; let i = $index) {
            <li
              [class.done]="i < stage(c.status)"
              [class.current]="i === stage(c.status)"
              [class.failed]="i === stage(c.status) && c.status === rejected"
              [class.upcoming]="i > stage(c.status)"
            >
              <span class="step-dot">
                @if (i < stage(c.status)) {
                  <app-icon name="check" />
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span class="step-label">{{ step }}</span>
            </li>
          }
        </ol>

        <dl class="facts">
          <div class="fact">
            <span class="fact-icon" aria-hidden="true"><app-icon name="activity" /></span>
            <div>
              <dt>Status</dt>
              <dd>{{ label[c.status] }}</dd>
            </div>
          </div>
          <div class="fact">
            <span class="fact-icon" aria-hidden="true"><app-icon name="calendar" /></span>
            <div>
              <dt>Submitted</dt>
              <dd>{{ c.submittedAt | date: 'mediumDate' }}</dd>
            </div>
          </div>
          @if (c.dueAt) {
            <div class="fact">
              <span class="fact-icon" aria-hidden="true"><app-icon name="clock" /></span>
              <div>
                <dt>Expected by</dt>
                <dd>{{ c.dueAt | date: 'mediumDate' }}</dd>
              </div>
            </div>
          }
        </dl>

        <div class="case-actions">
          <p class="case-note">
            <app-icon name="info" />
            Keep your case number handy to check progress again.
          </p>
          <app-button variant="outline" (click)="done()">
            <app-icon name="arrow-left" />
            Track another case
          </app-button>
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; width: min(100%, 620px); animation: fade-up var(--t-slow) var(--ease-out) both; }
    .status-card { position: relative; overflow: hidden; padding: clamp(1.35rem, 3.2vw, 2.35rem); border-color: rgba(203, 215, 230, 0.75); border-radius: var(--radius-xl); box-shadow: var(--shadow-md); }
    .status-card::before { position: absolute; inset: 0 0 auto; height: 4px; background: linear-gradient(90deg, var(--primary), #3f8cff 45%, var(--accent-bright)); content: ''; }
    .case-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
    .case-title-block { min-width: 0; }
    .case-no { display: inline-flex; align-items: center; margin-top: 0.55rem; color: var(--muted); font-family: var(--font-mono); font-size: 0.78rem; }
    .case-no app-icon { font-size: 14px; }
    .case-head h1 { margin-top: 0.35rem; font-size: clamp(1.45rem, 3vw, 1.9rem); }
    .status { flex: 0 0 auto; }
    .status app-icon { font-size: 15px; }
    .status-banner { display: flex; align-items: flex-start; gap: 0.8rem; margin-top: 1.35rem; padding: 0.95rem 1rem; border: 1px solid transparent; border-radius: 16px; }
    .banner-icon { display: grid; width: 40px; height: 40px; flex: 0 0 40px; place-items: center; border-radius: 12px; background: rgba(255, 255, 255, 0.72); font-size: 20px; }
    .status-banner strong { display: block; font-size: 0.95rem; }
    .status-banner p { margin: 0.15rem 0 0; font-size: 0.84rem; line-height: 1.5; }
    .tone-info { border-color: rgba(36, 87, 230, 0.18); background: var(--primary-softer); color: var(--primary-strong); }
    .tone-warning { border-color: rgba(163, 90, 8, 0.2); background: var(--warning-soft); color: #7c4306; }
    .tone-success { border-color: rgba(13, 122, 83, 0.2); background: var(--success-soft); color: #0b5c40; }
    .tone-danger { border-color: rgba(187, 45, 52, 0.2); background: var(--danger-soft); color: #8a1c17; }
    .tone-neutral { border-color: var(--border); background: var(--surface-muted); color: var(--text-secondary); }
    .timeline { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 1.5rem 0 0; padding: 0; list-style: none; }
    .timeline li { position: relative; display: grid; justify-items: center; gap: 0.45rem; color: var(--muted); font-size: 0.73rem; font-weight: 650; text-align: center; }
    .timeline li::before { position: absolute; top: 15px; left: -50%; z-index: 0; width: 100%; height: 3px; background: var(--border); content: ''; }
    .timeline li:first-child::before { display: none; }
    .timeline li.done::before, .timeline li.current::before { background: linear-gradient(90deg, var(--primary), var(--accent-bright)); }
    .step-dot { position: relative; z-index: 1; display: grid; width: 32px; height: 32px; place-items: center; border: 2px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--muted); font-size: 0.76rem; font-weight: 700; }
    .step-dot app-icon { font-size: 15px; }
    .done .step-dot { border-color: transparent; background: var(--accent); color: #fff; }
    .done, .current { color: var(--text); }
    .current .step-dot { border-color: var(--primary); color: var(--primary-strong); box-shadow: 0 0 0 5px rgba(36, 87, 230, 0.13); animation: pulse-ring 2.2s infinite; }
    .failed .step-dot { border-color: var(--danger); color: var(--danger); box-shadow: 0 0 0 5px rgba(187, 45, 52, 0.12); animation: none; }
    .upcoming { opacity: 0.72; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.7rem; margin: 1.6rem 0 0; }
    .fact { display: flex; align-items: center; gap: 0.65rem; padding: 0.75rem 0.85rem; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-soft); }
    .fact-icon { display: grid; width: 34px; height: 34px; flex: 0 0 34px; place-items: center; border-radius: 10px; background: var(--primary-soft); color: var(--primary); font-size: 17px; }
    .fact dt { color: var(--muted); font-size: 0.68rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
    .fact dd { margin: 0.1rem 0 0; font-size: 0.85rem; font-weight: 700; }
    .case-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.9rem; margin-top: 1.5rem; padding-top: 1.2rem; border-top: 1px solid var(--border); }
    .case-note { display: flex; align-items: flex-start; gap: 0.4rem; max-width: 30ch; margin: 0; color: var(--muted); font-size: 0.78rem; line-height: 1.5; }
    .case-note app-icon { flex: 0 0 auto; margin-top: 0.12rem; font-size: 15px; }
    @media (max-width: 560px) {
      .case-head { flex-direction: column; }
      .timeline { margin-top: 1.25rem; }
      .step-label { font-size: 0.68rem; }
      .case-actions { flex-direction: column-reverse; align-items: stretch; }
    }
  `,
})
export class CaseStatusComponent {
  readonly publicAccess = inject(PublicAccessService);
  private readonly router = inject(Router);
  readonly label = CaseStatusLabel;
  readonly waiting = CaseStatus.PendingClient;
  readonly rejected = CaseStatus.Rejected;
  readonly steps = ['Submitted', 'In review', 'Decision', 'Complete'];

  isDone(s: CaseStatus): boolean {
    return s === CaseStatus.Approved || s === CaseStatus.Completed;
  }

  done(): void {
    this.publicAccess.clear();
    void this.router.navigate(['/track']);
  }

  stage(s: CaseStatus): number {
    switch (s) {
      case CaseStatus.Submitted:
        return 0;
      case CaseStatus.InProgress:
      case CaseStatus.PendingClient:
        return 1;
      case CaseStatus.Approved:
      case CaseStatus.Rejected:
        return 2;
      default:
        return 4;
    }
  }

  tone(s: CaseStatus): 'info' | 'warning' | 'success' | 'danger' | 'neutral' {
    switch (s) {
      case CaseStatus.PendingClient:
        return 'warning';
      case CaseStatus.Approved:
      case CaseStatus.Completed:
        return 'success';
      case CaseStatus.Rejected:
        return 'danger';
      case CaseStatus.Closed:
        return 'neutral';
      default:
        return 'info';
    }
  }

  pillClass(s: CaseStatus): string {
    const t = this.tone(s);
    return t === 'neutral' ? 'status-inactive' : `badge-${t}`;
  }

  statusIcon(s: CaseStatus): IconName {
    switch (s) {
      case CaseStatus.Submitted:
        return 'clock';
      case CaseStatus.InProgress:
        return 'refresh';
      case CaseStatus.PendingClient:
        return 'alert-circle';
      case CaseStatus.Approved:
      case CaseStatus.Completed:
        return 'check-circle';
      case CaseStatus.Rejected:
        return 'ban';
      default:
        return 'shield-check';
    }
  }

  helper(s: CaseStatus): string {
    switch (s) {
      case CaseStatus.Submitted:
        return 'Your request has been received and is waiting to be reviewed.';
      case CaseStatus.InProgress:
        return 'Our team is reviewing your request.';
      case CaseStatus.PendingClient:
        return 'We need more information from you to continue. Please contact the office.';
      case CaseStatus.Approved:
        return 'Your request has been approved.';
      case CaseStatus.Rejected:
        return 'This request was not approved. Contact the office if you need more details.';
      case CaseStatus.Completed:
        return 'Your request has been completed.';
      default:
        return 'This case is closed.';
    }
  }
}
