// Mirrors Models/Common/Enums.cs. The API sends enums by name.

export enum OrgUnitType {
  Organization = 'Organization',
  Directorate = 'Directorate',
  Department = 'Department',
  Division = 'Division',
  Branch = 'Branch',
  Team = 'Team',
  Unit = 'Unit',
}

export const OrgUnitTypeOptions: readonly OrgUnitType[] = [
  OrgUnitType.Organization,
  OrgUnitType.Directorate,
  OrgUnitType.Department,
  OrgUnitType.Division,
  OrgUnitType.Branch,
  OrgUnitType.Team,
  OrgUnitType.Unit,
];

export enum BudgetYearStatus {
  Planned = 'Planned',
  Active = 'Active',
  Closed = 'Closed',
}

export enum UserStatus {
  Active = 'Active',
  Inactive = 'Inactive',
  Locked = 'Locked',
}

export enum CaseSource {
  External = 'External',
  Internal = 'Internal',
}

export enum CaseStatus {
  Submitted = 'Submitted',
  InProgress = 'InProgress',
  PendingClient = 'PendingClient',
  Approved = 'Approved',
  Rejected = 'Rejected',
  Completed = 'Completed',
  Closed = 'Closed',
}

export enum SubcaseStatus {
  Pending = 'Pending',
  Open = 'Open',
  InProgress = 'InProgress',
  Approved = 'Approved',
  Rejected = 'Rejected',
  Returned = 'Returned',
  Cancelled = 'Cancelled',
}

export enum ExecutionMode {
  Sequential = 'Sequential',
  Parallel = 'Parallel',
}

export enum RequiredFileType {
  Pdf = 'Pdf',
  Image = 'Image',
  Word = 'Word',
  Excel = 'Excel',
  Any = 'Any',
}

/** Label and accepted extensions shown for each file type (mirrors the API's RequiredFileType). */
export const RequiredFileTypeOptions: readonly { value: RequiredFileType; label: string; extensions: string }[] = [
  { value: RequiredFileType.Pdf, label: 'PDF', extensions: '.pdf' },
  { value: RequiredFileType.Image, label: 'Image', extensions: '.jpg, .jpeg, .png' },
  { value: RequiredFileType.Word, label: 'Word document', extensions: '.doc, .docx' },
  { value: RequiredFileType.Excel, label: 'Excel spreadsheet', extensions: '.xls, .xlsx' },
  { value: RequiredFileType.Any, label: 'Any file', extensions: 'Any file type' },
];

export enum SubcaseAction {
  Start = 'Start',
  Approve = 'Approve',
  Reject = 'Reject',
  Return = 'Return',
  /** Timeline only: the stage was given to someone (automatically or by a supervisor). */
  Reassign = 'Reassign',
}

export const CaseStatusLabel: Record<CaseStatus, string> = {
  [CaseStatus.Submitted]: 'Submitted',
  [CaseStatus.InProgress]: 'In Progress',
  [CaseStatus.PendingClient]: 'Waiting for you',
  [CaseStatus.Approved]: 'Approved',
  [CaseStatus.Rejected]: 'Rejected',
  [CaseStatus.Completed]: 'Completed',
  [CaseStatus.Closed]: 'Closed',
};

// Mirrors Helpers/Security/Permissions.cs.
export const Permissions = {
  UserView: 'user.view',
  UserManage: 'user.manage',
  RoleManage: 'role.manage',
  OrgUnitManage: 'org_unit.manage',
  CaseView: 'case.view',
  CaseCreate: 'case.create',
  CaseDecide: 'case.decide',
  CaseReassign: 'case.reassign',
  CaseEscalate: 'case.escalate',
  ReportView: 'report.view',
  WorkflowManage: 'workflow.manage',
  SmsTemplateManage: 'sms_template.manage',
  TenantManage: 'tenant.manage',
  AuditView: 'audit.view',
} as const;

/** Language of an SMS template, and the one an applicant wants their SMS in (mirrors the API's Language). */
export enum Language {
  Amharic = 'Amharic',
  English = 'English',
}

export const LanguageLabel: Record<Language, string> = {
  [Language.Amharic]: 'አማርኛ',
  [Language.English]: 'English',
};
