import { Component, inject, ViewEncapsulation } from '@angular/core';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-theme-toggle',
  standalone: false,
  templateUrl: './theme-toggle.component.html',
  styleUrl: './theme-toggle.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
}
