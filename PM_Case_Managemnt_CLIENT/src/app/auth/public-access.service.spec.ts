import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../shared/services/api.service';
import { CaseStatus } from '../shared/models/enums';
import { PublicAccessService } from './public-access.service';

describe('PublicAccessService', () => {
  it('verifies a case using the trimmed phone number', async () => {
    const api = {
      post: vi.fn().mockReturnValue(
        of({
          accessToken: 'token',
          expiresAt: '2030-01-01T00:00:00Z',
          case: {
            caseNumber: 'UTL-2026-000001',
            title: 'Utility connection',
            status: CaseStatus.Submitted,
            submittedAt: '2026-12-24T00:00:00Z',
            dueAt: null,
          },
        }),
      ),
    };
    TestBed.configureTestingModule({
      providers: [PublicAccessService, { provide: ApiService, useValue: api }],
    });

    await TestBed.inject(PublicAccessService).verify(' utl-2026-000001 ', ' 0911 000-000 ');

    expect(api.post).toHaveBeenCalledWith('/v1/public/auth/verify', {
      caseNumber: 'UTL-2026-000001',
      phoneNumber: '0911 000-000',
    });
  });
});
