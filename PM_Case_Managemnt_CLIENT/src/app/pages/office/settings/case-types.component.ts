import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits, Patterns } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { CaseType, CaseTypeCatalog } from '../../../shared/models/admin.models';
import { ApiService } from '../../../shared/services/api.service';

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
                    <td class="actions"><span class="skeleton skeleton-line budget-skel-sm"></span></td>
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
                      <span [class]="'status ' + (item.isActive ? 'budget-status-active' : 'budget-status-closed')">
                        <span class="status-dot" aria-hidden="true"></span>
                        {{ item.isActive ? 'Active' : 'Inactive' }}
                      </span>
                    </td>
                    <td class="actions">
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
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="empty-row">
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

      <!-- Create / Edit modal -->
      <dialog #editorDialog class="budget-dialog" aria-labelledby="ct-dialog-title" (close)="dialogError.set(null)">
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
          <div class="budget-dialog-body">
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

            <div class="ct-preview-box">
              <span class="ct-preview-label">Case number format</span>
              <code class="ct-preview-value">{{ livePreview() }}</code>
            </div>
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
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');

  readonly limits = Limits;
  readonly skeletonRows = [1, 2, 3];

  readonly items = signal<CaseType[]>([]);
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
  });

  constructor() {
    this.form.controls.code.valueChanges.pipe(takeUntilDestroyed()).subscribe((val) => {
      const upper = val.toUpperCase();
      if (upper !== val) this.form.controls.code.setValue(upper, { emitEvent: false });
      this.draftCode.set(upper);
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

  openCreate(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
    this.editing.set(null);
    this.form.reset({ name: '', code: '' });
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
    this.form.reset({ name: item.name, code: item.code });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.openDialog();
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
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
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(
          this.api.put(`/v1/admin/case-types/${editing.id}`, {
            name: values.name.trim(),
            code: values.code.trim().toUpperCase(),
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

  private openDialog(): void {
    const dialog = this.editorDialog()?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
    setTimeout(() => dialog?.querySelector<HTMLInputElement>('app-form-field input')?.focus({ preventScroll: true }));
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const catalog = await firstValueFrom(this.api.get<CaseTypeCatalog>('/v1/admin/case-types'));
      this.activeYearName.set(catalog.activeBudgetYearName);
      this.activeYearToken.set(catalog.activeBudgetYearToken);
      this.items.set(catalog.items);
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
