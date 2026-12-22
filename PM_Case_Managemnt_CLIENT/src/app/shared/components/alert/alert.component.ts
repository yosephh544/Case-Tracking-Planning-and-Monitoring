import { Component, input } from '@angular/core';
import { IconName } from '../icon/icon.component';

// <app-alert type="error">{{ message }}</app-alert>
@Component({
  selector: 'app-alert',
  standalone: false,
  template: `
    <div class="alert" [class]="'alert alert-' + type()" [attr.role]="type() === 'error' ? 'alert' : 'status'">
      <span class="alert-icon" aria-hidden="true">
        <app-icon [name]="icon()" />
      </span>
      <div class="alert-body"><ng-content /></div>
    </div>
  `,
  styles: `
    .alert {
      display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.85rem 1rem;
      border: 1px solid; border-radius: 14px; font-size: 0.88rem; font-weight: 550; line-height: 1.45;
      animation: panel-in var(--t-base) var(--ease-out) both;
    }
    .alert-icon { display: inline-flex; flex: 0 0 auto; margin-top: 0.12rem; font-size: 18px; }
    .alert-body { min-width: 0; }
    .alert-error { background: var(--danger-soft); border-color: rgba(187, 45, 52, 0.22); color: #8a1c17; }
    .alert-success { background: var(--success-soft); border-color: rgba(13, 122, 83, 0.22); color: #14532d; }
    .alert-info { background: var(--primary-soft); border-color: rgba(36, 87, 230, 0.2); color: var(--primary-strong); }
    .alert-warning { background: var(--warning-soft); border-color: rgba(163, 90, 8, 0.22); color: #7c4306; }
  `,
})
export class AlertComponent {
  readonly type = input<'error' | 'success' | 'info' | 'warning'>('info');

  icon(): IconName {
    switch (this.type()) {
      case 'error':
        return 'alert-circle';
      case 'success':
        return 'check-circle';
      case 'warning':
        return 'alert-circle';
      default:
        return 'info';
    }
  }
}
