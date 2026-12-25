import { BudgetYearStatus, ExecutionMode, OrgUnitType, RequiredFileType } from './enums';
import { UserListItem } from './auth.models';

export interface AdminUser extends UserListItem {
  orgUnitId: string;
  roles: { id: string; name: string; orgUnitType: OrgUnitType }[];
}

export interface AdminRole {
  id: string;
  name: string;
  description: string | null;
  orgUnitType: OrgUnitType;
  permissionKeys: string[];
  userCount: number;
}

export interface PermissionOption {
  key: string;
  name: string;
  description: string;
}

export interface PermissionModule {
  key: string;
  name: string;
  permissions: PermissionOption[];
}

export interface OrganizationUnit {
  id: string;
  parentUnitId: string | null;
  parentUnitName: string | null;
  name: string;
  unitType: OrgUnitType;
  path: string;
}

export type PerformanceBand = 'good' | 'watch' | 'risk' | 'empty';

export interface OrgUnitPerformance {
  id: string;
  parentUnitId: string | null;
  name: string;
  unitType: OrgUnitType;
  path: string;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
  performance: number;
  band: PerformanceBand;
}

export interface OrganizationPerformanceReport {
  overallPerformance: number;
  overallBand: PerformanceBand;
  totalUnits: number;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
  generatedAt: string;
  units: OrgUnitPerformance[];
}

export interface SmsTemplate {
  key: string;
  description: string;
  /** When the system sends it, e.g. "When a subcase is returned to the applicant". */
  trigger: string;
  body: string;
  defaultBody: string;
  isActive: boolean;
  isCustomized: boolean;
  placeholders: string[];
  rowVersion: string | null;
}

export interface SmsOverview {
  provider: string;
  /** False when the API only writes messages to its log (no gateway configured). */
  isLive: boolean;
  senderId: string | null;
  sampleValues: Record<string, string>;
  templates: SmsTemplate[];
}

export interface SmsTestResult {
  sent: boolean;
  isLive: boolean;
  provider: string;
  phoneNumber: string;
  body: string;
  error: string | null;
}

export type SmsStatus = 'Pending' | 'Sent' | 'Failed';

export interface SmsMessage {
  id: string;
  eventKey: string;
  eventName: string | null;
  caseRecordId: string | null;
  caseNumber: string | null;
  phoneNumber: string;
  body: string;
  status: SmsStatus;
  attempts: number;
  provider: string | null;
  lastError: string | null;
  isTest: boolean;
  createdAt: string;
  sentAt: string | null;
  nextAttemptAt: string | null;
}

export interface TenantSettings {
  name: string;
  code: string;
  smsSenderId: string | null;
  rowVersion: string;
}

export interface RequiredFile {
  id: string;
  name: string;
  fileType: RequiredFileType;
  isRequired: boolean;
  maxSizeMb: number;
  rowVersion: string;
}

export interface BudgetYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: BudgetYearStatus;
  rowVersion: string;
}

export interface CaseType {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  hasSubcases: boolean;
  orgUnitType: OrgUnitType | null;
  slaMinutes: number | null;
  nextNumber: number;
  sampleCaseNumber: string | null;
  subcaseCount: number;
  totalSlaMinutes: number;
  customerObligations: string[];
  requiredFiles: RequiredFile[];
  rowVersion: string;
}

export interface SubcaseRoleOption {
  id: string;
  name: string;
  orgUnitType: OrgUnitType;
}

export interface SubcaseDefinition {
  id: string;
  caseTypeId: string;
  name: string;
  order: number;
  executionMode: ExecutionMode;
  orgUnitType: OrgUnitType;
  roleId: string | null;
  roleName: string | null;
  slaMinutes: number | null;
  feeAmount: number | null;
  isActive: boolean;
  requiredFiles: RequiredFile[];
  rowVersion: string;
}

export interface CaseTypeCatalog {
  activeBudgetYearName: string | null;
  activeBudgetYearToken: string | null;
  items: CaseType[];
}

export interface AuditLogEntry {
  id: number;
  createdAt: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string;
  changes: string | null;
  ipAddress: string | null;
}

export interface DashboardSummary {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
}
