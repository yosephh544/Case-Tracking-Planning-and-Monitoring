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
  | 'sun'
  | 'moon';

@Component({
  selector: 'app-icon',
  standalone: false,
  template: `
    @switch (name()) {
      @case ('dashboard') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
      }
      @case ('users') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.2 19.5v-1.1a4.9 4.9 0 0 1 4.9-4.9h1.8a4.9 4.9 0 0 1 4.9 4.9v1.1z" />
          <path d="M16 5.2a3 3 0 0 1 0 5.6M17 13.6a4.6 4.6 0 0 1 3.6 4.5v1.4" />
        </svg>
      }
      @case ('building') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="4" y="3.5" width="16" height="17" rx="3" />
          <path d="M9 8.5h1.5M13.5 8.5H15M9 12.5h1.5M13.5 12.5H15M10 20.5v-3.5h4v3.5" />
        </svg>
      }
      @case ('shield') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3 20 6v5.3c0 4.5-3 7.7-8 9.7-5-2-8-5.2-8-9.7V6z" />
        </svg>
      }
      @case ('message') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4.5 5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H9.5L4.5 20V6.5A1.5 1.5 0 0 1 6 5z" />
          <path d="M8 9.2h8M8 12.6h5" />
        </svg>
      }
      @case ('settings') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7" />
        </svg>
      }
      @case ('file-text') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 3.5h8l4 4v13H6z" />
          <path d="M14 3.5v4h4M9 12h6M9 15.5h6M9 19h3.5" />
        </svg>
      }
      @case ('menu') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 7h16M4 12h16M4 17h10" />
        </svg>
      }
      @case ('close') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      }
      @case ('chevron-down') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
      }
      @case ('chevron-up') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 15 6-6 6 6" /></svg>
      }
      @case ('chevron-left') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m15 6-6 6 6 6" /></svg>
      }
      @case ('chevron-right') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg>
      }
      @case ('logout') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
          <path d="m14 8 4 4-4 4M18 12H9" />
        </svg>
      }
      @case ('lock') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
          <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3M12 14.5v2" />
        </svg>
      }
      @case ('unlock') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
          <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 6.6-1.6M12 14.5v2" />
        </svg>
      }
      @case ('search') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.6-3.6" />
        </svg>
      }
      @case ('plus') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14" /></svg>
      }
      @case ('edit') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17z" />
          <path d="m13.5 7.5 3 3" />
        </svg>
      }
      @case ('key') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="8" cy="16" r="4" />
          <path d="m11 13 9-9M16 8l3 3M19 5l2 2" />
        </svg>
      }
      @case ('ban') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="m5.6 5.6 12.8 12.8" />
        </svg>
      }
      @case ('check-circle') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12 2.7 2.7L16 9" />
        </svg>
      }
      @case ('alert-circle') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5V13M12 16.2h.01" />
        </svg>
      }
      @case ('info') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.8h.01" />
        </svg>
      }
      @case ('arrow-right') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12h16M14 6l6 6-6 6" /></svg>
      }
      @case ('arrow-left') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 12H4M10 6l-6 6 6 6" /></svg>
      }
      @case ('arrow-up-right') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M7 17 17 7M8 7h9v9" />
        </svg>
      }
      @case ('clock') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.2 2" />
        </svg>
      }
      @case ('calendar') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
        </svg>
      }
      @case ('eye') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      }
      @case ('eye-off') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m3 3 18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.1 3.9M6.3 7.4A16.4 16.4 0 0 0 2.5 12s3.5 6 9.5 6a9.7 9.7 0 0 0 4.2-.9" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </svg>
      }
      @case ('sparkles') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m12 3 1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
          <path d="m5 15 .6 1.7 1.7.6-1.7.6L5 19.6l-.6-1.7-1.7-.6 1.7-.6z" />
        </svg>
      }
      @case ('user-plus') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M19 8v6M16 11h6" />
        </svg>
      }
      @case ('user-check') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M16 11l2 2 4-4.2" />
        </svg>
      }
      @case ('layers') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3 3 8l9 5 9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5" />
        </svg>
      }
      @case ('activity') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M3 12h4l2.5-7 5 14 2.5-7h4" />
        </svg>
      }
      @case ('mail') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="3" y="5.5" width="18" height="13" rx="3" />
          <path d="m4.5 7.5 7.5 5.5 7.5-5.5" />
        </svg>
      }
      @case ('send') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z" />
        </svg>
      }
      @case ('sliders') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 7h9M18 7h2M4 17h2M12 17h8" />
          <circle cx="15.5" cy="7" r="2.2" />
          <circle cx="9" cy="17" r="2.2" />
        </svg>
      }
      @case ('filter') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" />
        </svg>
      }
      @case ('shield-check') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 3 20 6v5.3c0 4.5-3 7.7-8 9.7-5-2-8-5.2-8-9.7V6z" />
          <path d="m8.5 12 2.3 2.3 4.8-5" />
        </svg>
      }
      @case ('refresh') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M6.1 8.5A7.5 7.5 0 0 1 19 10.5M17.9 15.5A7.5 7.5 0 0 1 5 13.5" />
        </svg>
      }
      @case ('external-link') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M14 4h6v6M20 4l-9 9M19 13v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h4" />
        </svg>
      }
      @case ('check') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12 4.5 4.5L19 7" /></svg>
      }
      @case ('hash') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M9 3 7.5 21M16.5 3 15 21M4 8.5h16M3.5 15.5h16" />
        </svg>
      }
      @case ('id-card') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <circle cx="9" cy="11" r="2" />
          <path d="M6.8 16a2.6 2.6 0 0 1 4.4 0M14.5 10h4M14.5 13.5h3" />
        </svg>
      }
      @case ('user') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="8.2" r="3.4" />
          <path d="M5 19.2a7 7 0 0 1 14 0" />
        </svg>
      }
      @case ('ticket') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.6a2.4 2.4 0 0 0 0 4.8V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.6a2.4 2.4 0 0 0 0-4.8z" />
          <path d="M14.5 6.5v11" stroke-dasharray="2.2 2.6" />
        </svg>
      }
      @case ('phone') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M7.2 3.5h9.6A1.7 1.7 0 0 1 18.5 5.2v13.6a1.7 1.7 0 0 1-1.7 1.7H7.2a1.7 1.7 0 0 1-1.7-1.7V5.2a1.7 1.7 0 0 1 1.7-1.7z" />
          <path d="M10 6.5h4M11 17.5h2" />
        </svg>
      }
      @case ('list') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
        </svg>
      }
      @case ('history') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5M3.5 4v4.5H8" />
          <path d="M12 8v4.5l3 1.8" />
        </svg>
      }
      @case ('bolt') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M13 2.5 4.5 13.5H11l-1 8L18.5 10H12z" />
        </svg>
      }
      @case ('globe') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      }
      @case ('save') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M5 3.5h11l3 3v14H5zM8 3.5v5h7v-5M8 20.5v-6h8v6" />
        </svg>
      }
      @case ('copy') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="8" y="8" width="12" height="12" rx="2.5" />
          <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
        </svg>
      }
      @case ('inbox') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 5h16l2 9v5H2v-5zM2 14h6l1.5 2.5h5L16 14h6" />
        </svg>
      }
      @case ('sun') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      }
      @case ('moon') {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
        </svg>
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 1em;
      height: 1em;
      flex: 0 0 auto;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      line-height: 1;
      vertical-align: middle;
    }

    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.8;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
