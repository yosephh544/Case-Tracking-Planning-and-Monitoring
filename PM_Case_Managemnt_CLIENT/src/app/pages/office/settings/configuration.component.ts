import { Component, computed, inject, ViewEncapsulation } from '@angular/core';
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
  { label: 'Required files', route: 'required-files', icon: 'file-text', permission: Permissions.WorkflowManage },
  { label: 'Service areas', route: 'service-areas', icon: 'map-pin', permission: Permissions.WorkflowManage },
  { label: 'Positions', route: 'positions', icon: 'briefcase', permission: Permissions.UserManage },
  { label: 'Budget years', route: 'budget-years', icon: 'calendar', permission: Permissions.TenantManage },
  { label: 'SMS templates', route: 'sms-templates', icon: 'message', permission: Permissions.SmsTemplateManage },
  { label: 'Settings', route: 'settings', icon: 'settings', permission: Permissions.TenantManage },
];

@Component({
  selector: 'app-configuration',
  standalone: false,
  templateUrl: './configuration.component.html',
  styleUrl: './configuration.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class ConfigurationComponent {
  private readonly auth = inject(AuthService);
  readonly visibleTabs = computed(() => CONFIG_TABS.filter((tab) => this.auth.hasPermission(tab.permission)));
}
