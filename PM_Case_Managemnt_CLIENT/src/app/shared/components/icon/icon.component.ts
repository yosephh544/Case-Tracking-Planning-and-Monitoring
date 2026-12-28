import { Component, input } from '@angular/core';

export type IconName =
  | 'dashboard'
  | 'users'
  | 'building'
  | 'shield'
  | 'message'
  | 'settings'
  | 'file-text'
  | 'menu'
  | 'close'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-left'
  | 'chevron-right'
  | 'logout'
  | 'lock'
  | 'unlock'
  | 'search'
  | 'plus'
  | 'edit'
  | 'key'
  | 'ban'
  | 'check-circle'
  | 'alert-circle'
  | 'info'
  | 'arrow-right'
  | 'arrow-left'
  | 'arrow-up-right'
  | 'download'
  | 'clock'
  | 'calendar'
  | 'eye'
  | 'eye-off'
  | 'sparkles'
  | 'user-plus'
  | 'user-check'
  | 'layers'
  | 'activity'
  | 'mail'
  | 'send'
  | 'sliders'
  | 'filter'
  | 'shield-check'
  | 'refresh'
  | 'external-link'
  | 'check'
  | 'hash'
  | 'id-card'
  | 'user'
  | 'ticket'
  | 'phone'
  | 'list'
  | 'history'
  | 'bolt'
  | 'globe'
  | 'save'
  | 'copy'
  | 'inbox'
  | 'map-pin'
  | 'briefcase'
  | 'sun'
  | 'moon';

@Component({
  selector: 'app-icon',
  standalone: false,
  templateUrl: './icon.component.html',
  styleUrl: './icon.component.css',
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
