import { signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { ApiError } from '../../../shared/models/api-response';
import { CaseStatus } from '../../../shared/models/enums';
import { AlertComponent } from '../../../shared/components/alert/alert.component';
import { BrandComponent } from '../../../shared/components/brand/brand.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { FormFieldComponent } from '../../../shared/components/form-field/form-field.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { PublicAccessService } from '../../../auth/public-access.service';
import { PublicService } from '../../../shared/models/public-case.models';
import { TrackComponent } from './track.component';

const SERVICE: PublicService = {
  tenantCode: 'test',
  serviceCode: 'permit',
  version: 1,
  name: 'Building permit',
  description: 'Apply for a building permit.',
  formSchema: {
    type: 'object',
    properties: {
      address: { type: 'string', title: 'Property address' },
      category: { type: 'string', title: 'Permit type', enum: ['New', 'Renovation'] },
    },
    required: ['address', 'category'],
    additionalProperties: false,
  },
  documentRequirements: [
    { id: 'proof', name: 'Proof of ownership', required: true, allowedContentTypes: ['application/pdf'], maxBytes: 1048576 },
  ],
  fees: [{ name: 'Application fee', amount: 35, currency: 'ETB' }],
  statusLabels: { [CaseStatus.Submitted]: 'Submitted' },
  slaTargetDays: 14,
};

describe('TrackComponent', () => {
  async function setup() {
    const publicAccess = {
      currentCase: signal(null),
      currentTrack: signal(null),
      getServices: vi.fn().mockResolvedValue([SERVICE]),
      verify: vi.fn(),
      uploadIntakeFile: vi.fn().mockRejectedValue(new ApiError('File uploads are unavailable.', 503)),
      clear: vi.fn(),
    };

    await TestBed.configureTestingModule({
      declarations: [TrackComponent, AlertComponent, BrandComponent, ButtonComponent, FormFieldComponent, IconComponent],
      imports: [CommonModule, ReactiveFormsModule, RouterModule],
      providers: [provideRouter([]), { provide: PublicAccessService, useValue: publicAccess }],
    }).compileComponents();

    const fixture = TestBed.createComponent(TrackComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, publicAccess };
  }

  it('TrackComponent_RendersSchemaDrivenServices', async () => {
    const { fixture } = await setup();
    (fixture.nativeElement.querySelector('#request-tab') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.service-option') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Property address');
    expect(fixture.nativeElement.textContent).toContain('Permit type');
    expect(fixture.nativeElement.textContent).toContain('Application fee');
    expect(fixture.nativeElement.querySelector('select')).not.toBeNull();
  });

  it('TrackComponent_ShowsStorageUnavailableWithoutDroppingFormValues', async () => {
    const { fixture, component, publicAccess } = await setup();
    component.activeTab.set('request');
    fixture.detectChanges();
    component.selectService(SERVICE);
    component.intakeForm.get('fields.address')?.setValue('Main Street 5');

    const file = new File(['site plan'], 'site-plan.pdf', { type: 'application/pdf' });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file] });
    const change = new Event('change');
    Object.defineProperty(change, 'target', { value: input });
    await component.onFileSelected(SERVICE.documentRequirements[0], change);
    fixture.detectChanges();

    expect(publicAccess.uploadIntakeFile).toHaveBeenCalled();
    expect(component.intakeForm.get('fields.address')?.value).toBe('Main Street 5');
    expect(component.fieldFiles()['proof']?.name).toBe('site-plan.pdf');
    expect(fixture.nativeElement.textContent).toContain('File uploads are unavailable.');
  });
});

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
