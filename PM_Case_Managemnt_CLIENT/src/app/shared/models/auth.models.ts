import { CaseStatus, UserStatus } from './enums';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  tenantId: string;
  orgUnitId: string;
  orgUnitName: string;
  roles: string[];
  permissions: string[];
  mustChangePassword: boolean;
}

export interface LoginResponse {
  accessToken: string;
  expiresAt: string;
  user: AuthUser;
}

export interface PublicCaseSummary {
  caseNumber: string;
  title: string;
  status: CaseStatus;
  submittedAt: string;
  dueAt: string | null;
}

export interface PublicAccessResponse {
  accessToken: string;
  expiresAt: string;
  case: PublicCaseSummary;
}

export interface UserListItem {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
  positionName: string | null;
  status: UserStatus;
  orgUnitName: string;
  lastLoginAt: string | null;
  isLockedOut: boolean;
}
