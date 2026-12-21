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

export interface DashboardSummary {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
}
