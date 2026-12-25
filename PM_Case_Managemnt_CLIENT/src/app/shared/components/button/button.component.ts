import { Component, input, ViewEncapsulation } from '@angular/core';

// <app-button type="submit" [loading]="saving()" block>Save</app-button>
@Component({
  selector: 'app-button',
  standalone: false,
  templateUrl: './button.component.html',
  styleUrl: './button.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class ButtonComponent {
  readonly type = input<'button' | 'submit'>('button');
  readonly variant = input<'primary' | 'outline' | 'ghost' | 'danger'>('primary');
  readonly size = input<'md' | 'sm'>('md');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly block = input(false, { transform: (v: boolean | '') => v === '' || v });
}
