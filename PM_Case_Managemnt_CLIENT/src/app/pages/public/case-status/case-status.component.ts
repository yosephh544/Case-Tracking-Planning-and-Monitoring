import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PublicAccessService } from '../../../auth/public-access.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { CaseStatus, CaseStatusLabel } from '../../../shared/models/enums';

@Component({
  selector: 'app-case-status',
  standalone: false,
  templateUrl: './case-status.component.html',
  styleUrl: './case-status.component.css',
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
