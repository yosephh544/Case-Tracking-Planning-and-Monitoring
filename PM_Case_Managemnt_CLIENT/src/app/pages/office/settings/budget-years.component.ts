import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { BudgetYear } from '../../../shared/models/admin.models';
import { BudgetYearStatus } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';


@Component({
  selector: 'app-budget-years',
  standalone: false,
  templateUrl: './budget-years.component.html',
  styleUrl: './budget-years.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class BudgetYearsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly status = BudgetYearStatus;
  readonly skeletonRows = [1, 2, 3];

  readonly years = signal<BudgetYear[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<BudgetYear | null>(null);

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

  async activateYear(year: BudgetYear): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    const current = this.activeYear();
    const done = await this.confirm.confirmAction({
      title: `Activate “${year.name}”?`,
      text: current ? `This will close “${current.name}”.` : 'Sets this as the active budget year.',
      confirmText: 'Activate',
      tone: 'primary',
      action: () => firstValueFrom(this.api.post(`/v1/admin/budget-years/${year.id}/activate`)),
      errorMessage: e => this.errorMessage(e, 'Could not activate this budget year.'),
    });
    if (!done) return;
    this.success.set(`Activated “${year.name}”.`);
    await this.load();
  }

  async closeYear(year: BudgetYear): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    const done = await this.confirm.confirmAction({
      title: `Close “${year.name}”?`,
      text: 'Closed years are locked and cannot be reopened.',
      confirmText: 'Close year',
      icon: 'warning',
      action: () => firstValueFrom(this.api.post(`/v1/admin/budget-years/${year.id}/close`)),
      errorMessage: e => this.errorMessage(e, 'Could not close this budget year.'),
    });
    if (!done) return;
    this.success.set(`Closed “${year.name}”.`);
    await this.load();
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

  async deleteYear(year: BudgetYear): Promise<void> {
    this.openMenuId.set(null);
    this.error.set(null);
    this.success.set(null);
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${year.name}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/budget-years/${year.id}`)),
      errorMessage: e => this.errorMessage(e, 'Could not delete this budget year.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${year.name}”.`);
    await this.load();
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
