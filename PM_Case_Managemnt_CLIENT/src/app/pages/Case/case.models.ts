import { RequiredFile } from '../../shared/models/admin.models';
import {
  CaseSource,
  CaseStatus,
  ExecutionMode,
  Language,
  OrgUnitType,
  RequiredFileType,
  SubcaseAction,
  SubcaseStatus,
} from '../../shared/models/enums';

export interface CaseListItem {
  id: string;
  caseNumber: string;
  title: string;
  source: CaseSource;
  status: CaseStatus;
  clientName: string | null;
  createdAt: string;
  dueAt: string | null;
  serviceAreaName: string | null;
}

export interface CaseDetail extends CaseListItem {
  clientNationalId: string | null;
  clientPhoneNumber: string | null;
  clientLanguage: Language | null;
  updatedAt: string | null;
  caseTypeName: string | null;
  orgUnitName: string | null;
  /** The applicant's service area, e.g. "Bole › Woreda 03". */
  serviceAreaName: string | null;
  subcases: CaseSubcase[];
  attachments: CaseAttachment[];
  documents: CaseDocumentSlot[];
  history: CaseHistoryItem[];
  canUploadDocuments: boolean;
  canEditApplicant: boolean;
  canClose: boolean;
  closedAt: string | null;
  closedByUserName: string | null;
  maxFileBytes: number;
  rowVersion: string;
}

export interface CaseDocumentSlot {
  requiredFileId: string;
  name: string;
  fileType: RequiredFileType;
  isRequired: boolean;
  requiredAtRegistration: boolean;
  maxSizeMb: number;
  stages: string[];
  attachment: CaseAttachment | null;
}

export interface CaseAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  requiredFileId: string | null;
  requiredFileName: string | null;
  createdAt: string;
}

// File input `accept` per required file type (mirrors the API's FileStorage); empty means any file.
export const RequiredFileAccept: Record<RequiredFileType, string> = {
  [RequiredFileType.Pdf]: '.pdf',
  [RequiredFileType.Image]: '.jpg,.jpeg,.png',
  [RequiredFileType.Word]: '.doc,.docx',
  [RequiredFileType.Excel]: '.xls,.xlsx',
  [RequiredFileType.Any]: '',
};

// A document's own limit, never above the server's ceiling (0 = no ceiling known).
export function documentLimitBytes(maxSizeMb: number, ceilingBytes: number): number {
  const own = maxSizeMb * 1024 * 1024;
  return ceilingBytes > 0 ? Math.min(own, ceilingBytes) : own;
}

// Quick check before upload; the API re-checks size, extension and content.
export function checkDocument(fileType: RequiredFileType, file: File, maxBytes: number): string | null {
  if (file.size === 0) return 'The file is empty.';
  if (maxBytes && file.size > maxBytes) return `The file is larger than ${formatBytes(maxBytes)}.`;
  const allowed = RequiredFileAccept[fileType];
  if (!allowed) return null;
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
  return allowed.split(',').includes(ext) ? null : `Choose a ${allowed.replaceAll(',', ', ')} file.`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface CaseSubcase {
  id: string;
  name: string;
  order: number;
  executionMode: ExecutionMode;
  orgUnitType: OrgUnitType;
  orgUnitName: string | null;
  /** The branch area this stage is routed to. */
  serviceAreaName: string | null;
  status: SubcaseStatus;
  slaMinutes: number | null;
  startedAt: string | null;
  completedAt: string | null;
  waitingMinutes: number;
  waitingSince: string | null;
  assignedUserName: string | null;
  assignedUserId: string | null;
  assignedAt: string | null;
  /** The caller may move this stage to another employee or back to the unit queue. */
  canReassign: boolean;
  allowedActions: SubcaseAction[];
  rowVersion: string;
}

/** An employee who may take a stage, with how many active stages they already hold. */
export interface SubcaseAssignee {
  id: string;
  fullName: string;
  openStages: number;
  isCurrent: boolean;
}

export interface CaseHistoryItem {
  id: string;
  subcaseName: string;
  action: SubcaseAction;
  toStatus: SubcaseStatus;
  note: string | null;
  userName: string | null;
  at: string;
}

export interface IntakeSubcase {
  name: string;
  order: number;
  executionMode: ExecutionMode;
  orgUnitType: OrgUnitType;
  slaMinutes: number | null;
  feeAmount: number | null;
  requiredFiles: RequiredFile[];
}

export interface IntakeCaseType {
  id: string;
  name: string;
  code: string;
  hasSubcases: boolean;
  orgUnitType: OrgUnitType | null;
  totalSlaMinutes: number;
  nextCaseNumber: string | null;
  maxFileBytes: number;
  customerObligations: string[];
  requiredFiles: RequiredFile[];
  subcases: IntakeSubcase[];
  /** True when one of its handling stages sits in a branch-based unit. */
  requiresLocation: boolean;
}

/** A service area an applicant can be registered for; its unit receives the case. */
export interface IntakeLocation {
  id: string;
  parentId: string | null;
  name: string;
  /** Path from the top, e.g. "Bole › Woreda 03". */
  label: string;
  servingUnitName: string | null;
}

export interface CaseIntakeCatalog {
  activeBudgetYearName: string | null;
  items: IntakeCaseType[];
  /** Empty until service areas are configured. */
  locations: IntakeLocation[];
}

export interface CreatedCase {
  id: string;
  caseNumber: string;
}

export function formatMinutes(total: number | null | undefined): string {
  if (!total || total <= 0) return '—';
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.join(' ');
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

export interface CaseQueueItem {
  subcaseId: string;
  caseId: string;
  caseNumber: string;
  caseTitle: string;
  subcaseName: string;
  order: number;
  status: SubcaseStatus;
  orgUnitType: OrgUnitType;
  orgUnitName: string | null;
  serviceAreaName: string | null;
  clientName: string | null;
  slaMinutes: number | null;
  startedAt: string | null;
  waitingMinutes: number;
  waitingSince: string | null;
  missingDocuments: number;
  assignedUserName: string | null;
  allowedActions: SubcaseAction[];
  rowVersion: string;
}

export interface CaseQueueSummary {
  total: number;
  open: number;
  inProgress: number;
  returned: number;
  overTime: number;
}

export function subcaseStatusTone(status: SubcaseStatus): string {
  switch (status) {
    case SubcaseStatus.Approved:
      return 'status-active';
    case SubcaseStatus.Rejected:
      return 'status-danger';
    case SubcaseStatus.Returned:
      return 'status-warning';
    case SubcaseStatus.Pending:
    case SubcaseStatus.Cancelled:
      return 'status-pending';
    default:
      return 'status-info';
  }
}

export const SubcaseStatusLabel: Record<SubcaseStatus, string> = {
  [SubcaseStatus.Pending]: 'Pending',
  [SubcaseStatus.Open]: 'Open',
  [SubcaseStatus.InProgress]: 'In progress',
  [SubcaseStatus.Approved]: 'Approved',
  [SubcaseStatus.Rejected]: 'Rejected',
  [SubcaseStatus.Returned]: 'Returned to applicant',
  [SubcaseStatus.Cancelled]: 'Cancelled',
};

export interface PhaseTimed {
  startedAt: string | null;
  completedAt?: string | null;
  waitingMinutes: number;
  waitingSince: string | null;
  slaMinutes: number | null;
}

export interface PhaseTime {
  minutes: number;
  running: boolean;
  paused: boolean;
  over: boolean;
}

// Active time of one phase: from when someone took it to completion (or now), minus applicant waiting.
// Null until the phase is taken.
export function phaseTime(p: PhaseTimed, now = Date.now()): PhaseTime | null {
  if (!p.startedAt) return null;
  const done = !!p.completedAt;
  const end = done ? new Date(p.completedAt!).getTime() : now;
  let waiting = p.waitingMinutes;
  if (p.waitingSince && !done) waiting += Math.max(0, (now - new Date(p.waitingSince).getTime()) / 60000);
  const minutes = Math.max(0, Math.floor((end - new Date(p.startedAt).getTime()) / 60000 - waiting));
  return {
    minutes,
    running: !done && !p.waitingSince,
    paused: !done && !!p.waitingSince,
    over: !!p.slaMinutes && minutes > p.slaMinutes,
  };
}

export function formatSpent(minutes: number): string {
  return minutes < 1 ? '<1m' : formatMinutes(minutes);
}

/** What the browser can display inline: PDFs and the image types uploads accept. Word/Excel cannot. */
export function previewKind(contentType: string): 'image' | 'pdf' | null {
  const type = contentType.toLowerCase();
  if (type === 'application/pdf') return 'pdf';
  if (type === 'image/jpeg' || type === 'image/png') return 'image';
  return null;
}
