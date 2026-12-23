import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../../auth/auth.service';
import { IconName } from '../../../shared/components/icon/icon.component';
import { Permissions } from '../../../shared/models/enums';

export interface ConfigTab {
  label: string;
  route: string;
  icon: IconName;
  permission: string;
}

export const CONFIG_TABS: readonly ConfigTab[] = [
  { label: 'Case types', route: 'case-types', icon: 'layers', permission: Permissions.WorkflowManage },
  { label: 'Budget years', route: 'budget-years', icon: 'calendar', permission: Permissions.TenantManage },
  { label: 'SMS templates', route: 'sms-templates', icon: 'message', permission: Permissions.SmsTemplateManage },
  { label: 'Settings', route: 'settings', icon: 'settings', permission: Permissions.TenantManage },
];

@Component({
  selector: 'app-configuration',
  standalone: false,
  template: `
    <div class="config-shell">
      <nav class="config-tabs-card" aria-label="Configuration sections">
        <div class="config-tabs" role="tablist">
          @for (tab of visibleTabs(); track tab.route) {
            <a
              class="config-tab"
              [routerLink]="tab.route"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
              role="tab"
            >
              <app-icon [name]="tab.icon" aria-hidden="true" />
              <span>{{ tab.label }}</span>
            </a>
          }
        </div>
      </nav>

      <div class="config-body">
        <router-outlet />
      </div>
    </div>
  `,
})
export class ConfigurationComponent {
  private readonly auth = inject(AuthService);
  readonly visibleTabs = computed(() => CONFIG_TABS.filter((tab) => this.auth.hasPermission(tab.permission)));
}

@Component({
  selector: 'app-case-types-placeholder',
  standalone: false,
  template: `
    <div class="page">
      <section class="panel config-placeholder">
        <span class="icon-tile tone-violet" aria-hidden="true"><app-icon name="layers" /></span>
        <h2>Case types &amp; workflows</h2>
        <p>Service catalog, SLA timers, document checklists, and routing steps will be managed here.</p>
      </section>
    </div>
  `,
})
export class CaseTypesPlaceholderComponent {}
