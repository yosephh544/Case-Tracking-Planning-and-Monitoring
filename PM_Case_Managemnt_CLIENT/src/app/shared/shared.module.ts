import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AlertComponent } from './components/alert/alert.component';
import { BrandComponent } from './components/brand/brand.component';
import { ButtonComponent } from './components/button/button.component';
import { FormFieldComponent } from './components/form-field/form-field.component';
import { PaginationComponent } from './components/pagination/pagination.component';

const components = [AlertComponent, BrandComponent, ButtonComponent, FormFieldComponent, PaginationComponent];

// Import this in any feature module to get the shared UI components plus forms and router.
@NgModule({
  declarations: components,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  exports: [...components, CommonModule, ReactiveFormsModule, RouterModule],
})
export class SharedModule {}
