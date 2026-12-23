import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { BudgetYear } from '../../../shared/models/admin.models';
import { BudgetYearStatus } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';

type ConfirmKind = 'activate' | 'close' | 'delete';

@Component({
  selector: 'app-budget-years',
  standalone: false,
  template: `
    <div class="page budget-page">
      <header class="page-heading">
        <div>
          <h1>Budget years</h1>
        </div>
        <app-button type="button" (click)="openCreate()">
          <app-icon name="plus" aria-hidden="true" />
          Add budget year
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

      <section class="panel budget-list-panel" aria-labelledby="budget-list-title">
        <div class="budget-toolbar">
          <div class="budget-toolbar-left">
            <h2 id="budget-list-title">Years</h2>
            <span class="count-chip">{{ years().length }}</span>
          </div>
        </div>

        <div class="table-wrap budget-table-wrap">
          <table class="budget-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Period</th>
                <th>Duration</th>
                <th>Status</th>
                <th class="actions">Action</th>
              </tr>
            </thead>
            <tbody [attr.aria-busy]="loading()">
              @if (loading() && !years().length) {
                @for (row of skeletonRows; track row) {
                  <tr aria-hidden="true">
                    <td><span class="skeleton skeleton-line budget-skel-md"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-lg"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                    <td class="actions"><span class="skeleton skeleton-line budget-skel-sm"></span></td>
                  </tr>
                }
              } @else {
                @for (year of years(); track year.id) {
                  <tr [class.is-active-row]="year.status === status.Active">
                    <td>
                      <strong class="budget-name">{{ year.name }}</strong>
                    </td>
                    <td class="budget-period">
                      {{ formatDate(year.startDate) }} – {{ formatDate(year.endDate) }}
                    </td>
                    <td>
                      <span class="budget-days">{{ durationDays(year.startDate, year.endDate) }} days</span>
                    </td>
                    <td>
                      <span [class]="'status budget-status-' + year.status.toLowerCase()">
                        <span class="status-dot" aria-hidden="true"></span>
                        {{ year.status }}
                      </span>
                    </td>
                    <td class="actions">
                      @if (year.status === status.Closed) {
                        <span class="budget-locked">
                          <app-icon name="lock" aria-hidden="true" />
                          Locked
                        </span>
                      } @else {
                        <div class="budget-menu-wrap" (click)="$event.stopPropagation()">
                          <button
                            type="button"
                            class="budget-kebab"
                            [class.open]="openMenuId() === year.id"
                            [attr.aria-label]="'Actions for ' + year.name"
                            aria-haspopup="menu"
                            [attr.aria-expanded]="openMenuId() === year.id"
                            (click)="toggleMenu(year.id)"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                              <circle cx="12" cy="5" r="1.75" />
                              <circle cx="12" cy="12" r="1.75" />
                              <circle cx="12" cy="19" r="1.75" />
                            </svg>
                          </button>

                          @if (openMenuId() === year.id) {
                            <div class="budget-menu" role="menu">
                              @if (year.status === status.Planned) {
                                <button type="button" role="menuitem" class="budget-menu-item is-accent" (click)="askConfirm('activate', year)">
                                  <app-icon name="check-circle" aria-hidden="true" />
                                  Activate
                                </button>
                                <button type="button" role="menuitem" class="budget-menu-item" (click)="openEdit(year)">
                                  <app-icon name="edit" aria-hidden="true" />
                                  Edit
                                </button>
                                <button type="button" role="menuitem" class="budget-menu-item is-danger" (click)="askConfirm('delete', year)">
                                  <app-icon name="ban" aria-hidden="true" />
                                  Delete
                                </button>
                              } @else {
                                <button type="button" role="menuitem" class="budget-menu-item" (click)="openEdit(year)">
                                  <app-icon name="edit" aria-hidden="true" />
                                  Edit
                                </button>
                                <button type="button" role="menuitem" class="budget-menu-item is-danger" (click)="askConfirm('close', year)">
                                  <app-icon name="lock" aria-hidden="true" />
                                  Close
                                </button>
                              }
                            </div>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="empty-row">
                      <div class="empty-state">
                        <span class="icon-tile tone-slate" aria-hidden="true"><app-icon name="calendar" /></span>
                        <strong>No budget years yet</strong>
                        <app-button type="button" (click)="openCreate()">
                          <app-icon name="plus" aria-hidden="true" />
                          Add budget year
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

      <!-- Create / Edit modal -->
      <dialog #editorDialog class="budget-dialog" aria-labelledby="budget-dialog-title" (close)="dialogError.set(null)">
        <div class="budget-dialog-head">
          <div class="budget-dialog-title">
            <span [class]="'icon-tile ' + (editing() ? 'tone-violet' : 'tone-teal')" aria-hidden="true">
              <app-icon [name]="editing() ? 'edit' : 'calendar'" />
            </span>
            <h2 id="budget-dialog-title">{{ editing() ? 'Edit budget year' : 'Add budget year' }}</h2>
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
          <div class="budget-dialog-body">
            <app-form-field
              label="Name"
              icon="calendar"
              formControlName="name"
              placeholder="e.g. 2018 E.C. or FY 2026/27"
              autocomplete="off"
              [maxlength]="limits.budgetYearName"
            />

            <div class="form-grid">
              <label class="field">
                <span class="field-label">Start date</span>
                <input
                  class="input"
                  type="date"
                  formControlName="startDate"
                  [class.invalid]="form.controls.startDate.touched && form.controls.startDate.invalid"
                />
                @if (form.controls.startDate.touched && form.controls.startDate.invalid) {
                  <p class="field-error" role="alert">
                    <app-icon name="alert-circle" aria-hidden="true" />
                    <span>Required.</span>
                  </p>
                }
              </label>

              <label class="field">
                <span class="field-label">End date</span>
                <input
                  class="input"
                  type="date"
                  formControlName="endDate"
                  [class.invalid]="(form.controls.endDate.touched && form.controls.endDate.invalid) || dateRangeInvalid()"
                />
                @if (form.controls.endDate.touched && form.controls.endDate.invalid) {
                  <p class="field-error" role="alert">
                    <app-icon name="alert-circle" aria-hidden="true" />
                    <span>Required.</span>
                  </p>
                } @else if (dateRangeInvalid()) {
                  <p class="field-error" role="alert">
                    <app-icon name="alert-circle" aria-hidden="true" />
                    <span>Must be after start date.</span>
                  </p>
                }
              </label>
            </div>

            @if (draftDuration() !== null) {
              <div class="budget-duration-pill">
                <app-icon name="clock" aria-hidden="true" />
                <span>Duration: <strong>{{ draftDuration() }} days</strong></span>
              </div>
            }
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

      <!-- Activate / Close / Delete confirm modal -->
      <dialog #confirmDialog class="budget-dialog budget-confirm-dialog" aria-labelledby="budget-confirm-title" (close)="confirmState.set(null)">
        @if (confirmState(); as state) {
          <div class="budget-confirm-body">
            <span
              [class]="'icon-tile ' + (state.kind === 'activate' ? 'tone-teal' : state.kind === 'close' ? 'tone-amber' : 'tone-danger')"
              aria-hidden="true"
            >
              <app-icon [name]="state.kind === 'activate' ? 'check-circle' : state.kind === 'close' ? 'lock' : 'alert-circle'" />
            </span>
            <div>
              @switch (state.kind) {
                @case ('activate') {
                  <h2 id="budget-confirm-title">Activate “{{ state.year.name }}”?</h2>
                  @if (activeYear(); as current) {
                    <p>This will close “{{ current.name }}”.</p>
                  } @else {
                    <p>Sets this as the active budget year.</p>
                  }
                }
                @case ('close') {
                  <h2 id="budget-confirm-title">Close “{{ state.year.name }}”?</h2>
                  <p>Closed years are locked and cannot be reopened.</p>
                }
                @case ('delete') {
                  <h2 id="budget-confirm-title">Delete “{{ state.year.name }}”?</h2>
                  <p>This cannot be undone.</p>
                }
              }
            </div>
          </div>

          <div class="budget-dialog-foot">
            <app-button variant="outline" (click)="closeConfirm()">Cancel</app-button>
            <app-button
              [variant]="state.kind === 'activate' ? 'primary' : 'danger'"
              [loading]="acting()"
              (click)="runConfirm()"
            >
              {{ state.kind === 'activate' ? 'Activate' : state.kind === 'close' ? 'Close' : 'Delete' }}
            </app-button>
          </div>
        }
      </dialog>
    </div>
  `,
})
export class BudgetYearsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');
  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');

  readonly limits = Limits;
  readonly status = BudgetYearStatus;
  readonly skeletonRows = [1, 2, 3];

  readonly years = signal<BudgetYear[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<BudgetYear | null>(null);
  readonly confirmState = signal<{ kind: ConfirmKind; year: BudgetYear } | null>(null);

  readonly activeYear = computed(() => this.years().find((y) => y.status === BudgetYearStatus.Active) ?? null);

  readonly draftStart = signal('');
  readonly draftEnd = signal('');

  readonly dateRangeInvalid = computed(() => {
    const start = this.draftStart();
    const end = this.draftEnd();
    return Boolean(start && end && end <= start);
  });

  readonly draftDuration = computed(() => {
    const start = this.draftStart();
    const end = this.draftEnd();
    if (!start || !end || end <= start) return null;
    return this.durationDays(start, end);
  });

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.budgetYearName)] }),
    startDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    endDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    this.form.controls.startDate.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.draftStart.set(v));
    this.form.controls.endDate.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.draftEnd.set(v));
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

  openCreate(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(null);
    this.form.reset({ name: '', startDate: '', endDate: '' });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.openDialog();
  }

  openEdit(year: BudgetYear): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(year);
    this.form.reset({ name: year.name, startDate: year.startDate, endDate: year.endDate });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.openDialog();
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  askConfirm(kind: ConfirmKind, year: BudgetYear): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    this.confirmState.set({ kind, year });
    this.confirmDialog()?.nativeElement.showModal();
  }

  closeConfirm(): void {
    this.confirmDialog()?.nativeElement.close();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.dateRangeInvalid()) return;

    const values = this.form.getRawValue();
    const editing = this.editing();
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/budget-years/${editing.id}`, {
            name: values.name.trim(),
            startDate: values.startDate,
            endDate: values.endDate,
            rowVersion: editing.rowVersion,
          }),
        );
        this.success.set(`Updated “${values.name.trim()}”.`);
      } else {
        await firstValueFrom(
          this.api.post('/v1/admin/budget-years', {
            name: values.name.trim(),
            startDate: values.startDate,
            endDate: values.endDate,
          }),
        );
        this.success.set(`Created “${values.name.trim()}”.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this budget year.'));
    } finally {
      this.saving.set(false);
    }
  }

  async runConfirm(): Promise<void> {
    const state = this.confirmState();
    if (!state) return;
    this.acting.set(true);
    try {
      if (state.kind === 'activate') {
        await firstValueFrom(this.api.post(`/v1/admin/budget-years/${state.year.id}/activate`));
        this.success.set(`Activated “${state.year.name}”.`);
      } else if (state.kind === 'close') {
        await firstValueFrom(this.api.post(`/v1/admin/budget-years/${state.year.id}/close`));
        this.success.set(`Closed “${state.year.name}”.`);
      } else {
        await firstValueFrom(this.api.delete(`/v1/admin/budget-years/${state.year.id}`));
        this.success.set(`Deleted “${state.year.name}”.`);
      }
      this.closeConfirm();
      await this.load();
    } catch (e) {
      this.closeConfirm();
      this.error.set(this.errorMessage(e, 'Action failed.'));
    } finally {
      this.acting.set(false);
    }
  }

  durationDays(start: string, end: string): number {
    const s = Date.parse(`${start}T00:00:00Z`);
    const e = Date.parse(`${end}T00:00:00Z`);
    return Math.max(0, Math.round((e - s) / 86_400_000) + 1);
  }

  formatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.years.set(await firstValueFrom(this.api.get<BudgetYear[]>('/v1/admin/budget-years')));
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load budget years.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
