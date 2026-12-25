import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AlertComponent } from './components/alert/alert.component';
import { BrandComponent } from './components/brand/brand.component';
import { ButtonComponent } from './components/button/button.component';
import { FormFieldComponent } from './components/form-field/form-field.component';
import { IconComponent } from './components/icon/icon.component';
import { MultiSelectComponent } from './components/multi-select/multi-select.component';
import { OrgChartComponent } from './components/org-chart/org-chart.component';
import { PaginationComponent } from './components/pagination/pagination.component';
import { ThemeToggleComponent } from './components/theme-toggle/theme-toggle.component';
import { RequiredMarkerDirective } from './directives/required-marker.directive';

const components = [
  AlertComponent,
  BrandComponent,
  ButtonComponent,
  FormFieldComponent,
  IconComponent,
  MultiSelectComponent,
  OrgChartComponent,
  PaginationComponent,
  ThemeToggleComponent,
  RequiredMarkerDirective,
];

// Import this in any feature module to get the shared UI components plus forms and router.
@NgModule({
  declarations: components,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  exports: [...components, CommonModule, ReactiveFormsModule, RouterModule],
})
export class SharedModule {}
