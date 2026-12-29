import { CaseStatus, SubcaseStatus } from './enums';

export interface PublicFormFieldSchema {
  type?: 'string' | 'number' | 'integer' | 'boolean';
  title?: string;
  description?: string;
  format?: string;
  enum?: string[];
  default?: string | number | boolean | null;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

export interface PublicFormSchema {
  type: 'object';
  properties?: Record<string, PublicFormFieldSchema>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface PublicDocumentRequirement {
  id: string;
  name: string;
  required: boolean;
  allowedContentTypes: string[];
  maxBytes: number;
}

export interface PublicLocation {
  id: string;
  label: string;
  servingUnitName: string | null;
}

export interface PublicService {
  tenantCode: string;
  serviceCode: string;
  version: number;
  name: string;
  description: string;
  formSchema: PublicFormSchema;
  documentRequirements: PublicDocumentRequirement[];
  fees: unknown[];
  statusLabels: Record<string, string>;
  slaTargetDays: number | null;
  locations: PublicLocation[];
  requiresLocation: boolean;
}

export interface PublicCaseCreated {
  caseNumber: string;
  status: CaseStatus;
  createdAt: string;
  dueAt: string | null;
  requiresVerification: boolean;
}

export interface PublicCaseEvent {
  eventType: string;
  message: string;
  occurredAt: string;
}

export interface PublicWorkflowStage {
  stageCode: string;
  name: string;
  sortOrder: number;
  status: SubcaseStatus;
  startedAt: string | null;
  completedAt: string | null;
}

export interface PublicUpdateRequest {
  requestId: string;
  title: string;
  message: string;
  fieldsSchema: PublicFormSchema;
  documentRequirements: PublicDocumentRequirement[];
  expiresAt: string | null;
}

export interface PublicCaseTrack {
  caseNumber: string;
  title: string;
  serviceCode: string;
  serviceVersion: number;
  status: CaseStatus;
  statusLabel: string;
  createdAt: string;
  dueAt: string | null;
  timeline: PublicCaseEvent[];
  stages: PublicWorkflowStage[];
  activeRequests: PublicUpdateRequest[];
}

export interface PublicUploadGrant {
  attachmentId: string;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: string;
}
