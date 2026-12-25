import { Component, input } from '@angular/core';
import { IconName } from '../icon/icon.component';

// <app-alert type="error">{{ message }}</app-alert>
@Component({
  selector: 'app-alert',
  standalone: false,
  templateUrl: './alert.component.html',
  styleUrl: './alert.component.css',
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
