import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../shared/services/api.service';
import { ApiError } from '../shared/models/api-response';
import { PublicAccessResponse, PublicCaseSummary } from '../shared/models/auth.models';
import {
  PublicCaseCreated,
  PublicCaseTrack,
  PublicService,
  PublicUpdateRequest,
  PublicUploadGrant,
} from '../shared/models/public-case.models';

// Public (accountless) access: Case Number + phone number gives a short-lived token for that one case.
// Kept in memory only, so closing or reloading the tab ends access.
@Injectable({ providedIn: 'root' })
export class PublicAccessService {
  private readonly api = inject(ApiService);

  private readonly accessToken = signal<string | null>(null);
  private readonly expiresAt = signal<number>(0);
  readonly currentCase = signal<PublicCaseSummary | null>(null);
  readonly currentTrack = signal<PublicCaseTrack | null>(null);

  token(): string | null {
    return Date.now() < this.expiresAt() ? this.accessToken() : null;
  }

  hasAccess(): boolean {
    return this.token() !== null && this.currentCase() !== null;
  }

  async verify(caseNumber: string, phoneNumber: string): Promise<PublicCaseSummary> {
    this.clear();
    const res = await firstValueFrom(
      this.api.post<PublicAccessResponse>('/v1/public/auth/verify', {
        caseNumber: caseNumber.trim().toUpperCase(),
        phoneNumber: phoneNumber.trim(),
      }),
    );
    this.accessToken.set(res.accessToken);
    this.expiresAt.set(Date.parse(res.expiresAt));
    this.currentCase.set(res.case);
    this.currentTrack.set(null);
    return res.case;
  }

  async getServices(): Promise<PublicService[]> {
    return firstValueFrom(this.api.get<PublicService[]>('/v1/public/services'));
  }

  async createCase(
    request: {
      tenantCode: string;
      serviceCode: string;
      serviceVersion: number;
      nationalId: string;
      fullName: string;
      phoneNumber: string;
      serviceAreaId?: string | null;
      fields: Record<string, unknown>;
      attachmentIds: string[];
    },
    idempotencyKey: string,
  ): Promise<PublicCaseCreated> {
    return firstValueFrom(
      this.api.post<PublicCaseCreated>(
        '/v1/public/cases',
        request,
        new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
      ),
    );
  }

  async refreshTrack(): Promise<PublicCaseTrack> {
    const currentCase = this.currentCase();
    if (!currentCase) throw new ApiError('Verify your case details to continue.', 401);
    const result = await firstValueFrom(
      this.api.get<PublicCaseTrack>('/v1/public/cases/track', { caseNumber: currentCase.caseNumber }),
    );
    this.currentTrack.set(result);
    this.currentCase.set({
      caseNumber: result.caseNumber,
      title: result.title,
      status: result.status,
      submittedAt: result.createdAt,
      dueAt: result.dueAt,
    });
    return result;
  }

  async respond(
    caseNumber: string,
    request: { requestId: string; fields: Record<string, unknown>; attachmentIds: string[] },
    idempotencyKey: string,
  ): Promise<void> {
    await firstValueFrom(
      this.api.post<unknown>(
        `/v1/public/cases/${encodeURIComponent(caseNumber)}/respond`,
        request,
        new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
      ),
    );
  }

  async uploadIntakeFile(
    service: PublicService,
    requirementId: string,
    file: File,
  ): Promise<string> {
    const grant = await firstValueFrom(
      this.api.post<PublicUploadGrant>('/v1/attachments/presign', {
        tenantCode: service.tenantCode,
        serviceCode: service.serviceCode,
        serviceVersion: service.version,
        requirementId,
        fileName: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      }),
    );
    await uploadFile(grant, file);
    return grant.attachmentId;
  }

  async uploadResponseFile(
    track: PublicCaseTrack,
    request: PublicUpdateRequest,
    requirementId: string,
    file: File,
  ): Promise<string> {
    const grant = await firstValueFrom(
      this.api.post<PublicUploadGrant>(
        `/v1/public/cases/${encodeURIComponent(track.caseNumber)}/attachments/presign`,
        {
          serviceCode: track.serviceCode,
          serviceVersion: track.serviceVersion,
          requestId: request.requestId,
          requirementId,
          fileName: file.name,
          contentType: file.type,
          sizeBytes: file.size,
        },
      ),
    );
    await uploadFile(grant, file);
    return grant.attachmentId;
  }

  clear(): void {
    this.accessToken.set(null);
    this.expiresAt.set(0);
    this.currentCase.set(null);
    this.currentTrack.set(null);
  }
}

async function uploadFile(grant: PublicUploadGrant, file: File): Promise<void> {
  const response = await fetch(grant.uploadUrl, {
    method: 'PUT',
    headers: grant.headers,
    body: file,
  });
  if (!response.ok) throw new ApiError('The selected file could not be uploaded. Please try again.', response.status);
}
