import { signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { CaseStatus, SubcaseStatus } from '../../../shared/models/enums';
import { PublicCaseTrack } from '../../../shared/models/public-case.models';
import { AlertComponent } from '../../../shared/components/alert/alert.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PublicAccessService } from '../../../auth/public-access.service';
import { CaseStatusComponent } from './case-status.component';

const TRACK: PublicCaseTrack = {
  caseNumber: 'PERMI-2026-12345678',
  title: 'Building permit',
  serviceCode: 'permit',
  serviceVersion: 1,
  status: CaseStatus.PendingClient,
  statusLabel: 'Waiting for you',
  createdAt: '2026-12-23T12:00:00Z',
  dueAt: '2027-01-06T12:00:00Z',
  timeline: [
    { eventType: 'Submitted', message: 'Application received.', occurredAt: '2026-12-23T12:00:00Z' },
    { eventType: 'InformationRequested', message: 'Please provide a site plan.', occurredAt: '2026-12-24T12:00:00Z' },
  ],
  stages: [
    { stageCode: 'review', name: 'Initial review', sortOrder: 1, status: SubcaseStatus.InProgress, startedAt: null, completedAt: null },
    { stageCode: 'approval', name: 'Final approval', sortOrder: 2, status: SubcaseStatus.Pending, startedAt: null, completedAt: null },
  ],
  activeRequests: [
    {
      requestId: 'request-1',
      title: 'Site plan needed',
      message: 'Provide the plan and the permit number.',
      fieldsSchema: {
        type: 'object',
        properties: {
          permitNumber: { type: 'string', title: 'Permit number' },
          approvedForInspection: { type: 'boolean', title: 'Available for inspection' },
        },
        required: ['permitNumber', 'approvedForInspection'],
        additionalProperties: false,
      },
      documentRequirements: [
        {
          id: 'site-plan',
          name: 'Site plan',
          required: true,
          allowedContentTypes: ['application/pdf'],
          maxBytes: 1048576,
        },
      ],
      expiresAt: null,
    },
  ],
};

describe('CaseStatusComponent', () => {
  async function setup() {
    const publicAccess = {
      currentCase: signal({
        caseNumber: TRACK.caseNumber,
        title: TRACK.title,
        status: TRACK.status,
        submittedAt: TRACK.createdAt,
        dueAt: TRACK.dueAt,
      }),
      currentTrack: signal(TRACK),
      refreshTrack: vi.fn().mockResolvedValue(TRACK),
      respond: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
    };
    await TestBed.configureTestingModule({
      declarations: [CaseStatusComponent, AlertComponent, ButtonComponent, IconComponent],
      imports: [CommonModule, ReactiveFormsModule, RouterModule],
      providers: [provideRouter([]), { provide: PublicAccessService, useValue: publicAccess }],
    }).compileComponents();

    const fixture = TestBed.createComponent(CaseStatusComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, publicAccess };
  }

  it('CaseStatus_RendersVariablePublicTimelineAndSubcases', async () => {
    const { fixture } = await setup();

    expect(fixture.nativeElement.textContent).toContain('Application received.');
    expect(fixture.nativeElement.textContent).toContain('Please provide a site plan.');
    expect(fixture.nativeElement.textContent).toContain('Initial review');
    expect(fixture.nativeElement.textContent).toContain('Final approval');
    expect(fixture.nativeElement.querySelectorAll('.timeline-event').length).toBe(2);
  });

  it('ResponseForm_EnforcesConfiguredRequiredFieldsAndDocuments', async () => {
    const { fixture, component, publicAccess } = await setup();

    await component.submitResponse(TRACK.activeRequests[0]);
    fixture.detectChanges();

    expect(publicAccess.respond).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Permit number is required.');
    expect(fixture.nativeElement.textContent).toContain('Site plan is required.');
  });

  it('ResponseForm_SubmitsSchemaValuesAndUploadedAttachmentReferences', async () => {
    const { component, publicAccess } = await setup();
    component.responseForm(TRACK.activeRequests[0]).setValue({ permitNumber: 'B-12', approvedForInspection: false });
    component.responseAttachmentIds.set({ 'request-1': { 'site-plan': 'attachment-1' } });

    await component.submitResponse(TRACK.activeRequests[0]);

    expect(publicAccess.respond).toHaveBeenCalledWith(TRACK.caseNumber, {
      requestId: 'request-1',
      fields: { permitNumber: 'B-12', approvedForInspection: false },
      attachmentIds: ['attachment-1'],
    }, expect.any(String));
    expect(publicAccess.refreshTrack).toHaveBeenCalledTimes(2);
  });

  it('ResponseForm_ReusesIdempotencyKeyWhenRetryingTheSameRequest', async () => {
    const { component, publicAccess } = await setup();
    component.responseForm(TRACK.activeRequests[0]).setValue({ permitNumber: 'B-12', approvedForInspection: false });
    component.responseAttachmentIds.set({ 'request-1': { 'site-plan': 'attachment-1' } });

    await component.submitResponse(TRACK.activeRequests[0]);
    await component.submitResponse(TRACK.activeRequests[0]);

    const calls = vi.mocked(publicAccess.respond).mock.calls;
    expect(calls[1][2]).toBe(calls[0][2]);
  });
});

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
