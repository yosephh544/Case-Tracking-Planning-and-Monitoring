import { CaseSource, CaseStatus } from '../../shared/models/enums';

export interface CaseListItem {
  id: string;
  caseNumber: string;
  title: string;
  source: CaseSource;
  status: CaseStatus;
  clientName: string | null;
  createdAt: string;
  dueAt: string | null;
}

export interface CaseDetail extends CaseListItem {
  updatedAt: string | null;
  rowVersion: string;
}

export interface CaseSummary {
  total: number;
  open: number;
  pendingClient: number;
  resolved: number;
}

export function caseStatusTone(status: CaseStatus): string {
  switch (status) {
    case CaseStatus.Approved:
    case CaseStatus.Completed:
      return 'status-active';
    case CaseStatus.PendingClient:
      return 'status-warning';
    case CaseStatus.Rejected:
      return 'status-danger';
    case CaseStatus.Closed:
      return 'status-inactive';
    default:
      return 'status-info';
  }
}
