import { Directive, inject } from '@angular/core';
import { NgControl, Validators } from '@angular/forms';

// Marks every reactive control that has Validators.required with aria-required="true".
// Screen readers announce it, and the global `.field` styles draw the red * after the field's label,
// so forms never add markers by hand. Validators toggled at runtime are picked up on the next change detection.
// <app-form-field> marks its own inner <input> instead (see FormFieldComponent).
@Directive({
  selector: '[formControlName]:not(app-form-field),[formControl]:not(app-form-field)',
  standalone: false,
  host: { '[attr.aria-required]': 'required() ? "true" : null' },
})
export class RequiredMarkerDirective {
  private readonly ngControl = inject(NgControl, { self: true, optional: true });

  required(): boolean {
    return !!this.ngControl?.control?.hasValidator(Validators.required);
  }
}
