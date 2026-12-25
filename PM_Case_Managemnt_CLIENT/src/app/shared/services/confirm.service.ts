import { Injectable } from '@angular/core';
import Swal, { SweetAlertIcon } from 'sweetalert2';

export interface ConfirmActionOptions {
  title: string;
  text?: string;
  confirmText: string;
  /** danger: red button, warning icon, Cancel focused. primary: blue button, question icon. */
  tone?: 'danger' | 'primary';
  icon?: SweetAlertIcon;
  /** Runs while the alert shows a spinner; a thrown error is shown inside the alert. */
  action: () => Promise<unknown>;
  errorMessage: (error: unknown) => string;
  /** Render inside this element, e.g. an open modal <dialog> (the top layer hides anything outside it). */
  target?: HTMLElement | null;
}

export type ConfirmDeleteOptions = Omit<ConfirmActionOptions, 'confirmText' | 'tone'> & { confirmText?: string };

export interface PromptNoteOptions {
  title: string;
  text?: string;
  inputLabel: string;
  placeholder?: string;
  confirmText: string;
  tone?: 'danger' | 'primary';
  maxLength?: number;
  /** Message shown when the note is left empty. */
  requiredMessage: string;
  action: (note: string) => Promise<unknown>;
  errorMessage: (error: unknown) => string;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  /** Resolves true once the action has succeeded, false if the user cancelled. */
  async confirmAction(options: ConfirmActionOptions): Promise<boolean> {
    const danger = (options.tone ?? 'danger') === 'danger';
    const result = await Swal.fire({
      title: options.title,
      text: options.text,
      icon: options.icon ?? (danger ? 'warning' : 'question'),
      showCancelButton: true,
      confirmButtonText: options.confirmText,
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: danger,
      buttonsStyling: false,
      heightAuto: false,
      target: options.target ?? 'body',
      customClass: {
        popup: 'app-swal',
        confirmButton: `app-swal-btn ${danger ? 'app-swal-danger' : 'app-swal-primary'}`,
        cancelButton: 'app-swal-btn app-swal-cancel',
      },
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async () => {
        try {
          await options.action();
          return true;
        } catch (e) {
          Swal.showValidationMessage(options.errorMessage(e));
          return false;
        }
      },
    });
    return result.isConfirmed;
  }

  confirmDelete(options: ConfirmDeleteOptions): Promise<boolean> {
    return this.confirmAction({
      ...options,
      text: options.text ?? 'This cannot be undone.',
      confirmText: options.confirmText ?? 'Delete',
      tone: 'danger',
    });
  }

  /** Asks for a required note (e.g. a rejection reason), then runs the action with it. */
  async promptNote(options: PromptNoteOptions): Promise<boolean> {
    const danger = (options.tone ?? 'danger') === 'danger';
    const result = await Swal.fire({
      title: options.title,
      text: options.text,
      icon: danger ? 'warning' : 'question',
      input: 'textarea',
      inputLabel: options.inputLabel,
      inputPlaceholder: options.placeholder,
      inputAttributes: { maxlength: String(options.maxLength ?? 1000), 'aria-label': options.inputLabel },
      inputValidator: (value) => (value?.trim() ? null : options.requiredMessage),
      showCancelButton: true,
      confirmButtonText: options.confirmText,
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      buttonsStyling: false,
      heightAuto: false,
      customClass: {
        popup: 'app-swal',
        input: 'app-swal-textarea',
        confirmButton: `app-swal-btn ${danger ? 'app-swal-danger' : 'app-swal-primary'}`,
        cancelButton: 'app-swal-btn app-swal-cancel',
      },
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async (value: string) => {
        try {
          await options.action(value.trim());
          return true;
        } catch (e) {
          Swal.showValidationMessage(options.errorMessage(e));
          return false;
        }
      },
    });
    return result.isConfirmed;
  }

  /** Explains why something cannot be done yet. Resolves true if the user picks the follow-up action. */
  async blocked(options: { title: string; text: string; actionText: string; target?: HTMLElement | null }): Promise<boolean> {
    const result = await Swal.fire({
      title: options.title,
      text: options.text,
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: options.actionText,
      cancelButtonText: 'Close',
      reverseButtons: true,
      buttonsStyling: false,
      heightAuto: false,
      target: options.target ?? 'body',
      customClass: {
        popup: 'app-swal',
        confirmButton: 'app-swal-btn app-swal-primary',
        cancelButton: 'app-swal-btn app-swal-cancel',
      },
    });
    return result.isConfirmed;
  }
}
