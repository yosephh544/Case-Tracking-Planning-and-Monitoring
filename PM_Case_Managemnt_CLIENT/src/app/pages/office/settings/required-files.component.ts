import { Component, ElementRef, HostListener, OnInit, inject, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Limits } from '../../../shared/limits';
import { ApiError } from '../../../shared/models/api-response';
import { RequiredFile } from '../../../shared/models/admin.models';
import { RequiredFileType, RequiredFileTypeOptions } from '../../../shared/models/enums';
import { ApiService } from '../../../shared/services/api.service';
import { ConfirmService } from '../../../shared/services/confirm.service';

@Component({
  selector: 'app-required-files',
  standalone: false,
  templateUrl: './required-files.component.html',
  styleUrl: './required-files.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class RequiredFilesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly editorDialog = viewChild<ElementRef<HTMLDialogElement>>('editorDialog');

  readonly limits = Limits;
  readonly fileTypes = RequiredFileTypeOptions;
  readonly skeletonRows = [1, 2, 3];
  readonly sizePresets = [2, 5, 10, 25];
  readonly typeBadge: Record<RequiredFileType, string> = {
    [RequiredFileType.Pdf]: 'PDF',
    [RequiredFileType.Image]: 'IMG',
    [RequiredFileType.Word]: 'DOC',
    [RequiredFileType.Excel]: 'XLS',
    [RequiredFileType.Any]: 'ANY',
  };

  readonly files = signal<RequiredFile[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly openMenuId = signal<string | null>(null);
  readonly editing = signal<RequiredFile | null>(null);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(Limits.name)] }),
    fileType: new FormControl<RequiredFileType | ''>('', { nonNullable: true, validators: [Validators.required] }),
    isRequired: new FormControl(true, { nonNullable: true }),
    maxSizeMb: new FormControl<number | null>(Limits.requiredFileDefaultMb, {
      validators: [Validators.required, Validators.min(1), Validators.max(Limits.requiredFileMaxMb)],
    }),
  });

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

  typeLabel(type: RequiredFileType): string {
    return this.fileTypes.find((t) => t.value === type)?.label ?? type;
  }

  typeExtensions(type: RequiredFileType | ''): string {
    return this.fileTypes.find((t) => t.value === type)?.extensions ?? '';
  }

  openCreate(): void {
    this.resetMessages();
    this.editing.set(null);
    this.form.reset({ name: '', fileType: '', isRequired: true, maxSizeMb: Limits.requiredFileDefaultMb });
    this.openDialog();
  }

  openEdit(file: RequiredFile): void {
    this.resetMessages();
    this.editing.set(file);
    this.form.reset({ name: file.name, fileType: file.fileType, isRequired: file.isRequired, maxSizeMb: file.maxSizeMb });
    this.openDialog();
  }

  setSize(mb: number): void {
    this.form.controls.maxSizeMb.setValue(mb);
    this.form.controls.maxSizeMb.markAsTouched();
  }

  closeEditor(): void {
    this.editorDialog()?.nativeElement.close();
  }

  async save(): Promise<void> {
    this.dialogError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const { name, fileType, isRequired, maxSizeMb } = this.form.getRawValue();
    const editing = this.editing();
    const body = { name: name.trim(), fileType, isRequired, maxSizeMb };
    this.saving.set(true);
    try {
      if (editing) {
        await firstValueFrom(this.api.put(`/v1/admin/required-files/${editing.id}`, { ...body, rowVersion: editing.rowVersion }));
        this.success.set(`Updated “${body.name}”.`);
      } else {
        await firstValueFrom(this.api.post('/v1/admin/required-files', body));
        this.success.set(`Created “${body.name}”.`);
      }
      this.closeEditor();
      await this.load();
    } catch (e) {
      this.dialogError.set(this.errorMessage(e, 'Could not save this required file.'));
    } finally {
      this.saving.set(false);
    }
  }

  async deleteFile(file: RequiredFile): Promise<void> {
    this.resetMessages();
    const deleted = await this.confirm.confirmDelete({
      title: `Delete “${file.name}”?`,
      action: () => firstValueFrom(this.api.delete(`/v1/admin/required-files/${file.id}`)),
      errorMessage: (e) => this.errorMessage(e, 'Could not delete this required file.'),
    });
    if (!deleted) return;
    this.success.set(`Deleted “${file.name}”.`);
    await this.load();
  }

  private resetMessages(): void {
    this.openMenuId.set(null);
    this.error.set(null);
    this.dialogError.set(null);
    this.success.set(null);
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
      this.files.set(await firstValueFrom(this.api.get<RequiredFile[]>('/v1/admin/required-files')));
    } catch (e) {
      this.error.set(this.errorMessage(e, 'Could not load required files.'));
    } finally {
      this.loading.set(false);
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
  }
}
