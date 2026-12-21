import { Component, input } from '@angular/core';

// <app-button type="submit" [loading]="saving()" block>Save</app-button>
@Component({
  selector: 'app-button',
  standalone: false,
  template: `
    <button
      class="btn"
      [class.btn-primary]="variant() === 'primary'"
      [class.btn-outline]="variant() === 'outline'"
      [class.btn-block]="block()"
      [type]="type()"
      [disabled]="disabled() || loading()"
      [attr.aria-busy]="loading()"
    >
      @if (loading()) {
        <span class="spinner" aria-hidden="true"></span>
      }
      <ng-content />
    </button>
  `,
  styles: `
    :host { display: contents; }
  `,
})
export class ButtonComponent {
  readonly type = input<'button' | 'submit'>('button');
  readonly variant = input<'primary' | 'outline'>('primary');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(false, { transform: (v: boolean | '') => v === '' || v });
}
