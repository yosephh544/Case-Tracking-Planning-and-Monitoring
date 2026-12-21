import { Component, input } from '@angular/core';

// <app-alert type="error">{{ message }}</app-alert>
@Component({
  selector: 'app-alert',
  standalone: false,
  template: `
    <div class="alert" [class]="'alert alert-' + type()" [attr.role]="type() === 'error' ? 'alert' : 'status'">
      <ng-content />
    </div>
  `,
  styles: `
    .alert { padding: 0.75rem 1rem; border-radius: 10px; font-size: 0.92rem; line-height: 1.4; border: 1px solid; }
    .alert-error { background: var(--danger-soft); border-color: #f5c2c0; color: #8a1c17; }
    .alert-success { background: var(--success-soft); border-color: #b7e4c7; color: #14532d; }
    .alert-info { background: var(--primary-soft); border-color: #c7d4f0; color: var(--primary); }
  `,
})
export class AlertComponent {
  readonly type = input<'error' | 'success' | 'info'>('info');
}
