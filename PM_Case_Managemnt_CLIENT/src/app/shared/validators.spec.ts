import { FormControl, FormGroup } from '@angular/forms';
import { matchOther, strongPassword } from './validators';

describe('validators', () => {
  it('strongPassword needs 8+ chars with upper, lower, digit and symbol', () => {
    for (const weak of ['short1!', 'alllowercase1!', 'ALLUPPER1!', 'NoDigits!!', 'NoSymbol123']) {
      expect(strongPassword(new FormControl(weak))).not.toBeNull();
    }
    expect(strongPassword(new FormControl('Good@1234'))).toBeNull();
    expect(strongPassword(new FormControl(''))).toBeNull(); // "required" handles empty
  });

  it('matchOther compares with the named sibling', () => {
    const g = new FormGroup({ password: new FormControl('Good@1234'), confirm: new FormControl('Other@1234', matchOther('password')) });
    expect(g.controls.confirm.errors?.['mismatch']).toBeTruthy();
    g.controls.confirm.setValue('Good@1234');
    expect(g.controls.confirm.errors).toBeNull();
  });
});
