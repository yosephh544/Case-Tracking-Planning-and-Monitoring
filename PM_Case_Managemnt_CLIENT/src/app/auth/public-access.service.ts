import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../shared/services/api.service';
import { PublicAccessResponse, PublicCaseSummary } from '../shared/models/auth.models';

// Public (accountless) access: Case Number + phone number gives a short-lived token for that one case.
// Kept in memory only, so closing or reloading the tab ends access.
@Injectable({ providedIn: 'root' })
export class PublicAccessService {
  private readonly api = inject(ApiService);

  private readonly accessToken = signal<string | null>(null);
  private readonly expiresAt = signal<number>(0);
  readonly currentCase = signal<PublicCaseSummary | null>(null);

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
    return res.case;
  }

  clear(): void {
    this.accessToken.set(null);
    this.expiresAt.set(0);
    this.currentCase.set(null);
  }
}
