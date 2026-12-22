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
      [class.btn-ghost]="variant() === 'ghost'"
      [class.btn-danger]="variant() === 'danger'"
      [class.btn-sm]="size() === 'sm'"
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
  readonly variant = input<'primary' | 'outline' | 'ghost' | 'danger'>('primary');
  readonly size = input<'md' | 'sm'>('md');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(false, { transform: (v: boolean | '') => v === '' || v });
}
