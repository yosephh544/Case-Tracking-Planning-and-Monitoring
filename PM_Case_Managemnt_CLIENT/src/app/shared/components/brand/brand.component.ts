import { Component, input } from '@angular/core';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-brand',
  standalone: false,
  template: `
    <a class="brand" [routerLink]="link()" [attr.aria-label]="appName + ' home'">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <path d="M17 2 30 9.5v15L17 32 4 24.5v-15z" fill="#2f55c9" />
        <path d="M17 2 30 9.5v15L17 17z" fill="#1f3a8a" />
        <path d="M17 17 30 24.5 17 32z" fill="#f59e0b" />
        <rect x="12.5" y="12.5" width="9" height="9" rx="2" fill="#fff" />
      </svg>
      <span>{{ appName }}</span>
    </a>
  `,
  styles: `
    .brand { display: inline-flex; align-items: center; gap: 0.6rem; color: var(--text); font-size: 1.3rem; font-weight: 700; text-decoration: none; letter-spacing: -0.01em; }
  `,
})
export class BrandComponent {
  readonly appName = environment.appName;
  readonly link = input('/');
}
