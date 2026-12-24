import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { CaseType, CaseTypeCatalog, SubcaseDefinition, SubcaseRoleOption } from '../../../shared/models/admin.models';
import { ExecutionMode, OrgUnitType, OrgUnitTypeOptions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';

type DurationUnit = 'Minutes' | 'Hours' | 'Days';

@Component({
  selector: 'app-case-types',
  standalone: false,
  template: `
    <div class="page budget-page case-types-page">
      <header class="page-heading">
        <div>
          <h1>Case types</h1>
        </div>
        <app-button type="button" (click)="openCreate()">
          <app-icon name="plus" aria-hidden="true" />
          Add case type
        </app-button>
      </header>

      <div aria-live="polite">
        @if (error()) {
          <app-alert type="error">{{ error() }}</app-alert>
        }
        @if (success()) {
          <app-alert type="success">{{ success() }}</app-alert>
        }
      </div>

      <section class="panel budget-list-panel" aria-labelledby="case-types-title">
        <div class="budget-toolbar ct-toolbar">
          <div class="budget-toolbar-left">
            <h2 id="case-types-title">Types</h2>
            <span class="count-chip">{{ items().length }}</span>
          </div>

          @if (activeYearToken()) {
            <span class="ct-year-pill">
              <app-icon name="calendar" aria-hidden="true" />
              {{ activeYearName() }}
            </span>
          } @else if (!loading()) {
            <a class="ct-year-pill ct-year-missing" routerLink="/office/config/budget-years">
              <app-icon name="alert-circle" aria-hidden="true" />
              Set active budget year
            </a>
          }
        </div>

        <div class="table-wrap budget-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Case name</th>
                <th>Case code</th>
                <th>Next case number</th>
                <th>Total SLA</th>
                <th>Subcases</th>
                <th>Status</th>
                <th class="actions">Action</th>
              </tr>
            </thead>
            <tbody [attr.aria-busy]="loading()">
              @if (loading() && !items().length) {
                @for (row of skeletonRows; track row) {
                  <tr aria-hidden="true">
                    <td><span class="skeleton skeleton-line budget-skel-lg"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-md"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td class="actions"><span class="skeleton skeleton-line budget-skel-md"></span></td>
                  </tr>
                }
              } @else {
                @for (item of items(); track item.id) {
                  <tr>
                    <td><strong class="budget-name">{{ item.name }}</strong></td>
                    <td><code class="ct-code-chip">{{ item.code }}</code></td>
                    <td>
                      @if (item.sampleCaseNumber) {
                        <code class="ct-number-preview">{{ item.sampleCaseNumber }}</code>
                      } @else {
                        <span class="muted">—</span>
                      }
                    </td>
                    <td>
                      @if (item.totalSlaMinutes > 0) {
                        <span class="ct-sla-pill">
                          <app-icon name="clock" aria-hidden="true" />
                          {{ formatMinutes(item.totalSlaMinutes) }}
                        </span>
                      } @else {
                        <span class="muted">—</span>
                      }
                    </td>
                    <td>
                      <button type="button" class="ct-subcase-pill" (click)="openSubcases(item)">
                        <app-icon name="layers" aria-hidden="true" />
                        {{ item.subcaseCount }}
                      </button>
                    </td>
                    <td>
                      <span [class]="'status ' + (item.isActive ? 'budget-status-active' : 'budget-status-closed')">
                        <span class="status-dot" aria-hidden="true"></span>
                        {{ item.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="actions">
                      <div class="ct-row-actions">
                        <button type="button" class="ct-add-sub-btn" (click)="openSubcases(item, true)">
                          <app-icon name="plus" aria-hidden="true" />
                          Subcase
                        </button>

                        <div class="budget-menu-wrap" (click)="$event.stopPropagation()">
                          <button
                            type="button"
                            class="budget-kebab"
                            [class.open]="openMenuId() === item.id"
                            [attr.aria-label]="'Actions for ' + item.name"
                            aria-haspopup="menu"
                            [attr.aria-expanded]="openMenuId() === item.id"
                            (click)="toggleMenu(item.id)"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                              <circle cx="12" cy="5" r="1.75" />
                              <circle cx="12" cy="12" r="1.75" />
                              <circle cx="12" cy="19" r="1.75" />
                            </svg>
                          </button>

                          @if (openMenuId() === item.id) {
                            <div class="budget-menu" role="menu">
                              <button type="button" role="menuitem" class="budget-menu-item" (click)="openSubcases(item)">
                                <app-icon name="layers" aria-hidden="true" />
                                Subcases
                              </button>
                              <button type="button" role="menuitem" class="budget-menu-item" (click)="openEdit(item)">
                                <app-icon name="edit" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                class="budget-menu-item"
                                [class.is-accent]="!item.isActive"
                                (click)="toggleActive(item)"
                              >
                                <app-icon [name]="item.isActive ? 'ban' : 'check-circle'" aria-hidden="true" />
                                {{ item.isActive ? 'Deactivate' : 'Activate' }}
                              </button>
                              <button type="button" role="menuitem" class="budget-menu-item is-danger" (click)="askDelete(item)">
                                <app-icon name="close" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          }
                        </div>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="empty-row">
                      <div class="empty-state">
                        <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="layers" /></span>
                        <strong>No case types yet</strong>
                        <app-button type="button" (click)="openCreate()">
                          <app-icon name="plus" aria-hidden="true" />
                          Add case type
                        </app-button>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Create / Edit case type modal -->
      <dialog #editorDialog class="budget-dialog ct-type-dialog" aria-labelledby="ct-dialog-title" (close)="dialogError.set(null)">
        <div class="budget-dialog-head">
          <div class="budget-dialog-title">
            <span [class]="'icon-tile ' + (editing() ? 'tone-violet' : 'tone-blue')" aria-hidden="true">
              <app-icon [name]="editing() ? 'edit' : 'layers'" />
            </span>
            <h2 id="ct-dialog-title">{{ editing() ? 'Edit case type' : 'Add case type' }}</h2>
          </div>
          <button class="close-button" type="button" aria-label="Close" (click)="closeEditor()">
            <app-icon name="close" />
          </button>
        </div>

        @if (dialogError()) {
          <div class="budget-dialog-alert">
            <app-alert type="error">{{ dialogError() }}</app-alert>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="budget-dialog-body ct-type-body">
            <div class="form-grid">
              <app-form-field
                label="Case name"
                icon="file-text"
                formControlName="name"
                placeholder="e.g. Water Connection"
                autocomplete="off"
                [maxlength]="limits.name"
              />

              <app-form-field
                label="Case code"
                icon="hash"
                formControlName="code"
                placeholder="e.g. WTR"
                autocomplete="off"
                [maxlength]="limits.caseCode"
                patternMessage="Use 2 to 6 letters or digits."
              />
            </div>

            <div class="ct-preview-box">
              <span class="ct-preview-label">Case number format</span>
              <code class="ct-preview-value">{{ livePreview() }}</code>
            </div>

            <label class="field">
              <span class="ct-label-row">
                <span class="field-label">Prerequisites <span class="optional">(one per line)</span></span>
                @if (prereqCount() > 0) {
                  <span class="count-chip">{{ prereqCount() }}</span>
                }
              </span>
              <textarea
                class="input ct-textarea"
                rows="4"
                formControlName="prerequisitesText"
                placeholder="Application with receipt&#10;Kebele ID&#10;Site map"
              ></textarea>
            </label>

            <label class="field">
              <span class="ct-label-row">
                <span class="field-label">Customer obligations <span class="optional">(one per line)</span></span>
                @if (obligationCount() > 0) {
                  <span class="count-chip">{{ obligationCount() }}</span>
                }
              </span>
              <textarea
                class="input ct-textarea"
                rows="2"
                formControlName="obligationsText"
                placeholder="Customer must excavate the trench line"
              ></textarea>
            </label>
          </div>

          <div class="budget-dialog-foot">
            <app-button variant="outline" (click)="closeEditor()">Cancel</app-button>
            <app-button type="submit" [loading]="saving()">
              <app-icon name="save" aria-hidden="true" />
              {{ editing() ? 'Save' : 'Create' }}
            </app-button>
          </div>
        </form>
      </dialog>

      <!-- Subcases management modal -->
      <dialog #subcaseDialog class="budget-dialog ct-subcase-dialog" aria-labelledby="sub-dialog-title" (close)="onSubcaseDialogClosed()">
        @if (activeCaseType(); as ct) {
          <div class="budget-dialog-head">
            <div class="budget-dialog-title">
              <span class="icon-tile tone-teal" aria-hidden="true"><app-icon name="layers" /></span>
              <div class="ct-sub-title-group">
                <h2 id="sub-dialog-title">{{ ct.name }} · Stages</h2>
                @if (activeTotalSla() > 0) {
                  <span class="ct-sla-pill">
                    <app-icon name="clock" aria-hidden="true" />
                    {{ formatMinutes(activeTotalSla()) }}
                  </span>
                }
              </div>
            </div>
            <div class="ct-sub-head-actions">
              @if (!subFormOpen()) {
                <app-button type="button" size="sm" (click)="startAddSubcase()">
                  <app-icon name="plus" aria-hidden="true" />
                  Add subcase
                </app-button>
              }
              <button class="close-button" type="button" aria-label="Close" (click)="closeSubcases()">
                <app-icon name="close" />
              </button>
            </div>
          </div>

          <div class="budget-dialog-body ct-sub-body">
            @if (subError()) {
              <app-alert type="error">{{ subError() }}</app-alert>
            }

            @if (subFormOpen()) {
              <form class="ct-sub-form" [formGroup]="subForm" (ngSubmit)="saveSubcase()" novalidate>
                <div class="form-grid">
                  <div class="span-2">
                    <app-form-field
                      label="Stage / subcase name"
                      icon="file-text"
                      formControlName="name"
                      placeholder="e.g. Technical estimation"
                      autocomplete="off"
                      [maxlength]="limits.name"
                    />
                  </div>

                  <label class="field">
                    <span class="field-label">Order</span>
                    <input
                      class="input"
                      type="number"
                      min="1"
                      max="999"
                      formControlName="order"
                      [class.invalid]="subForm.controls.order.touched && subForm.controls.order.invalid"
                    />
                  </label>

                  <label class="field">
                    <span class="field-label">Execution</span>
                    <select class="input" formControlName="executionMode">
                      @for (m of executionModes; track m) {
                        <option [value]="m">{{ m }}</option>
                      }
                    </select>
                  </label>

                  <label class="field">
                    <span class="field-label">Unit type</span>
                    <select
                      class="input"
                      formControlName="orgUnitType"
                      [class.invalid]="subForm.controls.orgUnitType.touched && subForm.controls.orgUnitType.invalid"
                    >
                      <option value="" disabled>Select type</option>
                      @for (t of unitTypes; track t) {
                        <option [value]="t">{{ t }}</option>
                      }
                    </select>
                  </label>

                  <label class="field">
                    <span class="field-label">Role <span class="optional">(optional)</span></span>
                    <select class="input" formControlName="roleId">
                      <option value="">Any role</option>
                      @for (r of compatibleRoles(); track r.id) {
                        <option [value]="r.id">{{ r.name }}</option>
                      }
                    </select>
                  </label>

                  <div class="field">
                    <span class="field-label">Duration <span class="optional">(optional)</span></span>
                    <div class="ct-duration-inputs">
                      <input class="input" type="number" min="1" formControlName="durationValue" placeholder="e.g. 2" aria-label="Duration value" />
                      <select class="input" formControlName="durationUnit" aria-label="Duration unit">
                        @for (u of durationUnits; track u) {
                          <option [value]="u">{{ u }}</option>
                        }
                      </select>
                    </div>
                  </div>

                  <label class="field">
                    <span class="field-label">Fee <span class="optional">(optional)</span></span>
                    <input class="input" type="number" min="0" step="0.01" formControlName="feeAmount" placeholder="e.g. 46" />
                  </label>
                </div>

                <div class="ct-sub-form-actions">
                  <app-button variant="outline" size="sm" (click)="cancelSubForm()">Cancel</app-button>
                  <app-button type="submit" size="sm" [loading]="savingSub()">
                    <app-icon name="save" aria-hidden="true" />
                    {{ editingSub() ? 'Save' : 'Add subcase' }}
                  </app-button>
                </div>
              </form>
            }

            <div class="ct-sub-list" [attr.aria-busy]="loadingSubs()">
              @if (loadingSubs() && !subcases().length) {
                @for (row of skeletonRows; track row) {
                  <div class="ct-sub-row" aria-hidden="true">
                    <span class="skeleton ct-order-skel"></span>
                    <span class="skeleton skeleton-line budget-skel-lg"></span>
                  </div>
                }
              } @else {
                @for (sub of subcases(); track sub.id) {
                  <div class="ct-sub-row">
                    <span class="ct-order-badge">{{ sub.order }}</span>
                    <div class="ct-sub-copy">
                      <strong>{{ sub.name }}</strong>
                      <div class="ct-sub-meta">
                        <span [class]="'ct-meta-pill type-' + sub.orgUnitType.toLowerCase()">{{ sub.orgUnitType }}</span>
                        @if (sub.roleName) {
                          <span class="ct-meta-pill">{{ sub.roleName }}</span>
                        }
                        <span class="ct-meta-pill">{{ sub.executionMode }}</span>
                        @if (sub.slaMinutes) {
                          <span class="ct-meta-pill ct-sla-inline">{{ formatMinutes(sub.slaMinutes) }}</span>
                        }
                        @if (sub.feeAmount !== null && sub.feeAmount > 0) {
                          <span class="ct-meta-pill ct-fee-pill">{{ sub.feeAmount | number:'1.0-2' }} Birr</span>
                        }
                      </div>
                    </div>
                    <div class="ct-sub-actions">
                      <button type="button" class="org-icon-btn" (click)="startEditSubcase(sub)" [attr.aria-label]="'Edit ' + sub.name" title="Edit">
                        <app-icon name="edit" aria-hidden="true" />
                      </button>
                      <button type="button" class="org-icon-btn ct-del-btn" [disabled]="deletingSubId() === sub.id" (click)="deleteSubcase(sub)" [attr.aria-label]="'Delete ' + sub.name" title="Delete">
                        <app-icon name="close" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="ct-sub-empty">
                    <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="layers" /></span>
                    <strong>No subcases yet</strong>
                  </div>
                }
              }
            </div>

            @if (ct.prerequisites.length || ct.customerObligations.length) {
              <div class="ct-charter-summary">
                @if (ct.prerequisites.length) {
                  <div>
                    <h4>Prerequisites</h4>
                    <ul>
                      @for (p of ct.prerequisites; track $index) {
                        <li>{{ p }}</li>
                      }
                    </ul>
                  </div>
                }
                @if (ct.customerObligations.length) {
                  <div>
                    <h4>Customer obligations</h4>
                    <ul>
                      @for (o of ct.customerObligations; track $index) {
                        <li>{{ o }}</li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
          </div>
        }
      </dialog>

      <!-- Delete confirm modal -->
      <dialog #deleteDialog class="budget-dialog budget-confirm-dialog" aria-labelledby="ct-delete-title" (close)="deletingItem.set(null)">
        @if (deletingItem(); as item) {
          <div class="budget-confirm-body">
            <span class="icon-tile tone-danger" aria-hidden="true"><app-icon name="alert-circle" /></span>
            <div>
              <h2 id="ct-delete-title">Delete “{{ item.name }}”?</h2>
              <p>This cannot be undone.</p>
            </div>
          </div>
          <div class="budget-dialog-foot">
            <app-button variant="outline" (click)="closeDelete()">Cancel</app-button>
            <app-button variant="danger" [loading]="deleting()" (click)="confirmDelete()">Delete</app-button>
          </div>
        }
      </dialog>
    </div>
  `,
})
export class CaseTypesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');
  private readonly subcaseDialog = viewChild<ElementRef<HTMLDialogElement>>('subcaseDialog');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');

  readonly limits = Limits;
  readonly unitTypes = OrgUnitTypeOptions;
  readonly executionModes: readonly ExecutionMode[] = [ExecutionMode.Sequential, ExecutionMode.Parallel];
  readonly durationUnits: readonly DurationUnit[] = ['Minutes', 'Hours', 'Days'];
  readonly skeletonRows = [1, 2, 3];

  readonly items = signal<CaseType[]>([]);
  readonly roleOptions = signal<SubcaseRoleOption[]>([]);
  readonly activeYearName = signal<string | null>(null);
  readonly activeYearToken = signal<string | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly deleting = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<CaseType | null>(null);
  readonly deletingItem = signal<CaseType | null>(null);
  readonly draftCode = signal('');
  readonly draftPrereqs = signal('');
  readonly draftObligations = signal('');

  readonly prereqCount = computed(() => this.parseLines(this.draftPrereqs()).length);
  readonly obligationCount = computed(() => this.parseLines(this.draftObligations()).length);

  // Subcase modal state
  readonly activeCaseType = signal<CaseType | null>(null);
  readonly subcases = signal<SubcaseDefinition[]>([]);
  readonly loadingSubs = signal(false);
  readonly savingSub = signal(false);
  readonly deletingSubId = signal<string | null>(null);
  readonly subError = signal<string | null>(null);
  readonly subFormOpen = signal(false);
  readonly editingSub = signal<SubcaseDefinition | null>(null);
  readonly selectedSubUnitType = signal<OrgUnitType | ''>('');

  readonly compatibleRoles = computed(() => {
    const unitType = this.selectedSubUnitType();
    return unitType ? this.roleOptions().filter((r) => r.orgUnitType === unitType) : [];
  });

  readonly activeTotalSla = computed(() => {
    const byOrder = new Map<number, { seq: number; par: number }>();
    for (const s of this.subcases()) {
      if (!s.isActive) continue;
      const entry = byOrder.get(s.order) ?? { seq: 0, par: 0 };
      const mins = s.slaMinutes ?? 0;
      if (s.executionMode === ExecutionMode.Sequential) entry.seq += mins;
      else entry.par = Math.max(entry.par, mins);
      byOrder.set(s.order, entry);
    }
    let total = 0;
    for (const entry of byOrder.values()) total += entry.seq + entry.par;
    return total;
  });

  readonly livePreview = computed(() => {
    const year = this.activeYearToken() || 'YYYY';
    const rawCode = this.draftCode().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const code = rawCode || 'CODE';
    const nextNo = String(this.editing()?.nextNumber ?? 1).padStart(4, '0');
    return `${year}-${code}-${nextNo}`;
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(Limits.caseCode), Validators.pattern(Patterns.caseCode)],
    }),
    prerequisitesText: new FormControl('', { nonNullable: true }),
    obligationsText: new FormControl('', { nonNullable: true }),
  });

  readonly subForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    order: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(999)] }),
    executionMode: new FormControl<ExecutionMode>(ExecutionMode.Sequential, { nonNullable: true, validators: [Validators.required] }),
    orgUnitType: new FormControl<OrgUnitType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    roleId: new FormControl('', { nonNullable: true }),
    durationValue: new FormControl<number | null>(null, { validators: [Validators.min(1)] }),
    durationUnit: new FormControl<DurationUnit>('Minutes', { nonNullable: true }),
    feeAmount: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
  });

  constructor() {
    this.form.controls.code.valueChanges.pipe(takeUntilDestroyed()).subscribe((val) => {
      const upper = val.toUpperCase();
      if (upper !== val) this.form.controls.code.setValue(upper, { emitEvent: false });
      this.draftCode.set(upper);
    });
    this.form.controls.prerequisitesText.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.draftPrereqs.set(v));
    this.form.controls.obligationsText.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.draftObligations.set(v));
    this.subForm.controls.orgUnitType.valueChanges.pipe(takeUntilDestroyed()).subscribe((unitType) => {
      this.selectedSubUnitType.set(unitType);
      const currentRoleId = this.subForm.controls.roleId.value;
      if (currentRoleId && !this.roleOptions().some((r) => r.id === currentRoleId && r.orgUnitType === unitType)) {
        this.subForm.controls.roleId.setValue('');
      }
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.openMenuId.set(null);
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    this.openMenuId.set(null);
  }

  toggleMenu(id: string): void {
    this.openMenuId.update((current) => (current === id ? null : id));
  }

  formatMinutes(total: number): string {
    const days = Math.floor(total / 1440);
    const hours = Math.floor((total % 1440) / 60);
    const mins = total % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return parts.join(' ');
  }

  openCreate(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(null);
    this.form.reset({ name: '', code: '', prerequisitesText: '', obligationsText: '' });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.openDialog();
  }

  openEdit(item: CaseType): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(item);
    this.form.reset({
      name: item.name,
      code: item.code,
      prerequisitesText: item.prerequisites.join('\n'),
      obligationsText: item.customerObligations.join('\n'),
    });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.openDialog();
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async openSubcases(item: CaseType, openForm = false): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.subError.set(null);
    this.activeCaseType.set(item);
    this.subFormOpen.set(false);
    this.editingSub.set(null);
    this.subcases.set([]);
    const dialog = this.subcaseDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    await this.loadSubcases(item.id);
    if (openForm) this.startAddSubcase();
  }

  closeSubcases(): void {
    this.subcaseDialog()?.nativeElement.close();
  }

  onSubcaseDialogClosed(): void {
    this.activeCaseType.set(null);
    this.subFormOpen.set(false);
    this.subError.set(null);
  }

  startAddSubcase(): void {
    this.subError.set(null);
    this.editingSub.set(null);
    const nextOrder = this.subcases().reduce((max, s) => Math.max(max, s.order), 0) + 1;
    this.subForm.reset({
      name: '',
      order: nextOrder,
      executionMode: ExecutionMode.Sequential,
      orgUnitType: '',
      roleId: '',
      durationValue: null,
      durationUnit: 'Minutes',
      feeAmount: null,
    });
    this.subForm.markAsPristine();
    this.subForm.markAsUntouched();
    this.subFormOpen.set(true);
    setTimeout(() => this.subcaseDialog()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  startEditSubcase(sub: SubcaseDefinition): void {
    this.subError.set(null);
    this.editingSub.set(sub);
    const { value, unit } = this.splitDuration(sub.slaMinutes);
    this.subForm.reset({
      name: sub.name,
      order: sub.order,
      executionMode: sub.executionMode,
      orgUnitType: sub.orgUnitType,
      roleId: sub.roleId ?? '',
      durationValue: value,
      durationUnit: unit,
      feeAmount: sub.feeAmount,
    });
    this.subForm.markAsPristine();
    this.subForm.markAsUntouched();
    this.subFormOpen.set(true);
    setTimeout(() => this.subcaseDialog()?.nativeElement.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  cancelSubForm(): void {
    this.subFormOpen.set(false);
    this.editingSub.set(null);
    this.subError.set(null);
  }

  async saveSubcase(): Promise<void> {
    const ct = this.activeCaseType();
    if (!ct) return;
    this.subError.set(null);
    this.subForm.markAllAsTouched();
    if (this.subForm.invalid) return;

    const v = this.subForm.getRawValue();
    const slaMinutes = this.toMinutes(v.durationValue, v.durationUnit);
    const payload = {
      name: v.name.trim(),
      order: Number(v.order),
      executionMode: v.executionMode,
      orgUnitType: v.orgUnitType,
      roleId: v.roleId || null,
      slaMinutes,
      feeAmount: v.feeAmount !== null && v.feeAmount !== undefined && String(v.feeAmount) !== '' ? Number(v.feeAmount) : null,
      isActive: true,
    };

    this.savingSub.set(true);
    try {
      const editing = this.editingSub();
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/case-types/${ct.id}/subcases/${editing.id}`, {
            ...payload,
            rowVersion: editing.rowVersion,
          }),
        );
      } else {
        await firstValueFrom(this.api.post(`/v1/admin/case-types/${ct.id}/subcases`, payload));
      }
      this.subFormOpen.set(false);
      this.editingSub.set(null);
      await this.loadSubcases(ct.id);
      await this.load();
    } catch (e) {
      this.subError.set(this.errorMessage(e, 'Could not save this subcase.'));
    } finally {
      this.savingSub.set(false);
    }
  }

  async deleteSubcase(sub: SubcaseDefinition): Promise<void> {
    const ct = this.activeCaseType();
    if (!ct) return;
    this.subError.set(null);
    this.deletingSubId.set(sub.id);
    try {
      await firstValueFrom(this.api.delete(`/v1/admin/case-types/${ct.id}/subcases/${sub.id}`));
      await this.loadSubcases(ct.id);
      await this.load();
    } catch (e) {
      this.subError.set(this.errorMessage(e, 'Could not delete this subcase.'));
    } finally {
      this.deletingSubId.set(null);
    }
  }

  askDelete(item: CaseType): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    this.deletingItem.set(item);
    this.deleteDialog()?.nativeElement.showModal();
  }

  closeDelete(): void {
    this.deleteDialog()?.nativeElement.close();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const values = this.form.getRawValue();
    const editing = this.editing();
    const prerequisites = this.parseLines(values.prerequisitesText);
    const customerObligations = this.parseLines(values.obligationsText);
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/case-types/${editing.id}`, {
            name: values.name.trim(),
            code: values.code.trim().toUpperCase(),
            prerequisites,
            customerObligations,
            isActive: editing.isActive,
            rowVersion: editing.rowVersion,
          }),
        );
        this.success.set(`Updated “${values.name.trim()}”.`);
      } else {
        await firstValueFrom(
          this.api.post('/v1/admin/case-types', {
            name: values.name.trim(),
            code: values.code.trim().toUpperCase(),
            prerequisites,
            customerObligations,
            isActive: true,
          }),
        );
        this.success.set(`Created “${values.name.trim()}”.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this case type.'));
    } finally {
      this.saving.set(false);
    }
  }

  async toggleActive(item: CaseType): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    try {
      await firstValueFrom(
        this.api.put(`/v1/admin/case-types/${item.id}`, {
          name: item.name,
          code: item.code,
          prerequisites: item.prerequisites,
          customerObligations: item.customerObligations,
          isActive: !item.isActive,
          rowVersion: item.rowVersion,
        }),
      );
      this.success.set(`${item.isActive ? 'Deactivated' : 'Activated'} “${item.name}”.`);
      await this.load();
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not update status.'));
    }
  }

  async confirmDelete(): Promise<void> {
    const item = this.deletingItem();
    if (!item) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.delete(`/v1/admin/case-types/${item.id}`));
      this.closeDelete();
      this.success.set(`Deleted “${item.name}”.`);
      await this.load();
    } catch (e) {
      this.closeDelete();
      this.error.set(this.errorMessage(e, 'Could not delete this case type.'));
    } finally {
      this.deleting.set(false);
    }
  }

  private toMinutes(value: number | null, unit: DurationUnit): number | null {
    if (value === null || value === undefined || String(value) === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (unit === 'Days') return Math.round(n * 1440);
    if (unit === 'Hours') return Math.round(n * 60);
    return Math.round(n);
  }

  private splitDuration(minutes: number | null): { value: number | null; unit: DurationUnit } {
    if (!minutes || minutes <= 0) return { value: null, unit: 'Minutes' };
    if (minutes % 1440 === 0) return { value: minutes / 1440, unit: 'Days' };
    if (minutes % 60 === 0) return { value: minutes / 60, unit: 'Hours' };
    return { value: minutes, unit: 'Minutes' };
  }

  private parseLines(text: string): string[] {
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async loadSubcases(caseTypeId: string): Promise<void> {
    this.loadingSubs.set(true);
    try {
      const [subcases, roles] = await Promise.all([
        firstValueFrom(this.api.get<SubcaseDefinition[]>(`/v1/admin/case-types/${caseTypeId}/subcases`)),
        firstValueFrom(this.api.get<SubcaseRoleOption[]>('/v1/admin/case-types/role-options')),
      ]);
      this.subcases.set(subcases);
      this.roleOptions.set(roles);
    } catch (e) {
      this.subError.set(this.errorMessage(e, 'Could not load subcases.'));
    } finally {
      this.loadingSubs.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const catalog = await firstValueFrom(this.api.get<CaseTypeCatalog>('/v1/admin/case-types'));
      this.activeYearName.set(catalog.activeBudgetYearName);
      this.activeYearToken.set(catalog.activeBudgetYearToken);
      this.items.set(catalog.items);
      const active = this.activeCaseType();
      if (active) {
        const refreshed = catalog.items.find((i) => i.id === active.id);
        if (refreshed) this.activeCaseType.set(refreshed);
      }
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load case types.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
