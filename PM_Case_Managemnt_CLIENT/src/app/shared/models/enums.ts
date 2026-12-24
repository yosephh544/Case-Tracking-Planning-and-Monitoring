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
}

export enum ExecutionMode {
  Sequential = 'Sequential',
  Parallel = 'Parallel',
}

export enum SubcaseDecision {
  Approve = 'Approve',
  Reject = 'Reject',
  Return = 'Return',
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
