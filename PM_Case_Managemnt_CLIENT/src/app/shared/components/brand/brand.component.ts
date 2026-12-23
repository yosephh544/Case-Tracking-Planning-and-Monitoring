import { Component, input } from '@angular/core';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-brand',
  standalone: false,
  template: `
    <a class="brand" [class.brand-light]="tone() === 'light'" [routerLink]="link()" [attr.aria-label]="appName + ' home'">
      <span class="brand-mark" aria-hidden="true">
        <img src="logo.png" alt="" />
      </span>
      <span class="brand-text">
        <span class="brand-name">{{ appName }}</span>
        @if (subtitle()) {
          <span class="brand-sub">{{ subtitle() }}</span>
        }
      </span>
    </a>
  `,
  styles: `
    :host { display: inline-block; }
    .brand { display: inline-flex; align-items: center; gap: 0.7rem; color: var(--text); text-decoration: none; }
    .brand-mark {
      display: grid; width: 40px; height: 40px; flex: 0 0 auto; place-items: center; overflow: hidden; border-radius: 13px;
      background: #fff; color: #fff; font-size: 22px; padding: 2px;
      box-shadow: 0 10px 22px -10px rgba(36, 87, 230, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.28);
      transition: transform var(--t-base) var(--ease-spring), box-shadow var(--t-base) ease;
    }
    .brand-mark img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .brand:hover .brand-mark { transform: translateY(-1px) rotate(-3deg); box-shadow: 0 14px 26px -10px rgba(36, 87, 230, 0.8); }
    .brand-text { display: grid; gap: 0.05rem; line-height: 1.2; }
    .brand-name { font-size: 1.12rem; font-weight: 800; letter-spacing: -0.03em; }
    .brand-sub { color: var(--muted); font-size: 0.68rem; font-weight: 650; letter-spacing: 0.08em; text-transform: uppercase; }
    .brand-light { color: #fff; }
    .brand-light .brand-sub { color: rgba(226, 238, 255, 0.68); }
    .brand-light .brand-mark { background: #fff; box-shadow: 0 12px 26px -10px rgba(4, 15, 35, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.35); }
  `,
})
export class BrandComponent {
  readonly appName = environment.appName;
  readonly link = input('/');
  readonly subtitle = input('');
  readonly tone = input<'default' | 'light'>('default');
}
