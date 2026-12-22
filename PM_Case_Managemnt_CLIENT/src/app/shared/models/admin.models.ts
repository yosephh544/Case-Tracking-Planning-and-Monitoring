import { UserListItem } from './auth.models';

export interface AdminUser extends UserListItem {
  orgUnitId: string;
  roles: { id: string; name: string }[];
}

export interface AdminRole {
  id: string;
  name: string;
  description: string | null;
  permissionKeys: string[];
}

export interface PermissionOption {
  key: string;
  description: string;
}

export interface OrganizationUnit {
  id: string;
  parentUnitId: string | null;
  parentUnitName: string | null;
  name: string;
  unitType: string;
  path: string;
}

export interface SmsTemplate {
  key: string;
  description: string;
  body: string;
  isActive: boolean;
  isCustomized: boolean;
  placeholders: string[];
  rowVersion: string | null;
}

export interface TenantSettings {
  name: string;
  code: string;
  smsSenderId: string | null;
  rowVersion: string;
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
