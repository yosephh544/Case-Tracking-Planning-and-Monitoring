import { Component, input } from '@angular/core';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-brand',
  standalone: false,
  templateUrl: './brand.component.html',
  styleUrl: './brand.component.css',
})
export class BrandComponent {
  readonly appName = environment.appName;
  readonly link = input('/');
  readonly subtitle = input('');
  readonly tone = input<'default' | 'light'>('default');
}
