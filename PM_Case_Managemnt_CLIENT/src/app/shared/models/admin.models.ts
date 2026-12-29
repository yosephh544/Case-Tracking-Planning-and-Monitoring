import { BudgetYearStatus, ExecutionMode, OrgUnitType, RequiredFileType, Language } from './enums';
import { UserListItem } from './auth.models';

export interface AdminUser extends UserListItem {
  orgUnitId: string;
  /** The employee's branch/service area; required when their unit is branch-based. */
  serviceAreaId: string | null;
  serviceAreaName: string | null;
  positionId: string | null;
  roles: { id: string; name: string; orgUnitType: OrgUnitType }[];
}

/** A job title for one unit type, e.g. "Branch Manager" for branches. */
export interface Position {
  id: string;
  name: string;
  unitType: OrgUnitType;
  isActive: boolean;
  employeeCount: number;
  rowVersion: string;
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
  assignedJobs?: number;
  completedJobs?: number;
  performance?: number;
  band?: PerformanceBand;
}

/** A service area an employee can be assigned to, with the unit serving it. */
export interface StaffAreaOption {
  id: string;
  name: string;
  /** Path from the top, e.g. "Bole › Woreda 03". */
  label: string;
  orgUnitId: string | null;
  orgUnitName: string | null;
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
  id: string;
  name: string;
  eventKey: string;
  eventName: string | null;
  /** Null: applies to every case type without its own template for this event. */
  caseTypeId: string | null;
  caseTypeName: string | null;
  language: Language;
  body: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
}

export interface SmsEvent {
  key: string;
  name: string;
  /** When the system sends it, e.g. "When a subcase is returned to the applicant". */
  trigger: string;
  defaultBodies: Record<Language, string>;
  placeholders: string[];
}

export interface SmsOverview {
  provider: string;
  /** False when the API only writes messages to its log (no gateway configured). */
  isLive: boolean;
  senderId: string | null;
  sampleValues: Record<Language, Record<string, string>>;
  events: SmsEvent[];
  caseTypes: { id: string; name: string }[];
  templates: SmsTemplate[];
}

/** Suggested name and message the API composes for an event, case type and language. */
export interface SmsTemplateDraft {
  name: string;
  body: string;
  placeholders: string[];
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
  /** Exact unit of orgUnitType that handles the case (no subcases only); null = any unit of the type. */
  orgUnitId: string | null;
  orgUnitName: string | null;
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

/** An org unit a case type, subcase or service area can be linked to. */
export interface UnitOption {
  id: string;
  name: string;
  unitType: OrgUnitType;
  parentName: string | null;
}

/** A place applicants are served in (sub-city, woreda…). Cases for it go to the unit serving it. */
export interface ServiceArea {
  id: string;
  name: string;
  parentId: string | null;
  /** The area's own unit; null = served by its parent's unit. */
  orgUnitId: string | null;
  orgUnitName: string | null;
  isActive: boolean;
  rowVersion: string;
}

export interface SubcaseDefinition {
  id: string;
  caseTypeId: string;
  name: string;
  order: number;
  executionMode: ExecutionMode;
  orgUnitType: OrgUnitType;
  /** Exact unit of orgUnitType that handles every case's stage; null = any unit of the type. */
  orgUnitId: string | null;
  orgUnitName: string | null;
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
