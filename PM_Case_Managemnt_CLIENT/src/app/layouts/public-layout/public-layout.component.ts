import { Component } from '@angular/core';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-public-layout',
  standalone: false,
  template: `
    <main class="public-portal">
      <aside class="story-panel">
        <svg class="network-art" viewBox="0 0 720 900" fill="none" aria-hidden="true">
          <path d="M470 0v134h-80v108h-94v123m424-292H590v104h-84v106H402m318 79H610v105h-94v109H398M0 670h118v-82h102v-96h94" />
          <circle cx="390" cy="134" r="6" /><circle cx="296" cy="242" r="6" /><circle cx="610" cy="375" r="6" />
          <circle cx="516" cy="484" r="6" /><circle cx="220" cy="492" r="6" /><circle cx="118" cy="670" r="6" />
        </svg>
        <div class="story-content">
          <a class="portal-brand" routerLink="/track" [attr.aria-label]="appName + ' public portal'">
            <span class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <path d="M16 2.5 29 10v12L16 29.5 3 22V10L16 2.5Z" fill="currentColor" />
                <path d="M11 11h10v10H11z" fill="#fff" />
                <path d="M14 14h10v10H14z" fill="#6EE7D8" />
              </svg>
            </span>
            <span>{{ appName }}</span>
          </a>
          <div class="story-copy">
            <p class="story-kicker">PUBLIC SERVICE PORTAL</p>
            <h1>Every request deserves a clear path forward.</h1>
            <p class="story-description">
              Follow your service case from submission to resolution, with secure access and no account to create.
            </p>
            <ul class="benefits">
              <li>
                <span class="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></svg>
                </span>
                Check your case progress at any time
              </li>
              <li>
                <span class="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M4 5.5h16v11H9l-5 3v-14Z" /><path d="M8 9h8m-8 4h5" /></svg>
                </span>
                Use your case number and National ID
              </li>
              <li>
                <span class="benefit-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
                </span>
                Your case details stay private
              </li>
            </ul>
          </div>
          <p class="story-footer">A simpler way to stay informed about your service request.</p>
        </div>
      </aside>
      <section class="portal-main">
        <router-outlet />
      </section>
    </main>
  `,
  styleUrl: './layout.css',
})
export class PublicLayoutComponent {
  readonly appName = environment.appName;
}
