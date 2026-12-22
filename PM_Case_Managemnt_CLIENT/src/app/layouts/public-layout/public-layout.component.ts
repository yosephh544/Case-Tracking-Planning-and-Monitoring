import { Component } from '@angular/core';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-public-layout',
  standalone: false,
  template: `
    <div class="public-shell">
      <div class="shell-bg" aria-hidden="true">
        <span class="glow glow-a"></span>
        <span class="glow glow-b"></span>
        <span class="dots"></span>
        <svg class="route-art" viewBox="0 0 900 620" fill="none">
          <path d="M-40 488C150 488 198 348 358 348s214 114 366 114 188-88 248-184" />
          <circle cx="126" cy="474" r="6" />
          <circle cx="358" cy="348" r="7" />
          <circle cx="724" cy="462" r="6" />
        </svg>
      </div>

      <header class="shell-header">
        <app-brand link="/track" subtitle="Public service portal" />
        <div class="header-actions">
          <span class="shell-chip"><span class="chip-dot" aria-hidden="true"></span>Secure case tracking</span>
          <app-theme-toggle />
        </div>
      </header>

      <main class="portal-main">
        <router-outlet />
      </main>

      <footer class="shell-footer">
        <span>Private by design &middot; Your access ends when you close or reload this tab.</span>
        <span class="footer-brand">{{ appName }}</span>
      </footer>
    </div>
  `,
  styleUrl: './layout.css',
})
export class PublicLayoutComponent {
  readonly appName = environment.appName;
}
