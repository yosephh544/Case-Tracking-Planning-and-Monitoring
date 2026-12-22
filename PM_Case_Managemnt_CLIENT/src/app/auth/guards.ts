import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PublicAccessService } from './public-access.service';
import { isEmployeePortal } from './portal-mode';

// Office routes. Add `data: { permission: 'case.view' }` to a route to also require a permission.
// The API checks again on every call; this only keeps people off screens they can't use.
export const officeAuthGuard: CanActivateFn = async (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!(await auth.ensureSession())) {
    return router.createUrlTree(['/office/login'], { queryParams: { returnUrl: state.url } });
  }
  // A new or reset account must pick its own password before using anything else (the API enforces this too).
  if (auth.user()?.mustChangePassword && !state.url.startsWith('/office/change-password')) {
    return router.createUrlTree(['/office/change-password']);
  }
  const permission = route.data['permission'] as string | undefined;
  return !permission || auth.hasPermission(permission) ? true : router.createUrlTree(['/office']);
};

// Keeps a signed-in employee off the login page.
export const officeGuestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router); // inject() only works before the first await
  return (await auth.ensureSession()) ? router.createUrlTree(['/office']) : true;
};

export const publicCaseGuard: CanActivateFn = () =>
  inject(PublicAccessService).hasAccess() ? true : inject(Router).createUrlTree(['/track']);

export const publicPortalGuard: CanActivateFn = () =>
  isEmployeePortal ? inject(Router).createUrlTree(['/office/login']) : true;

export const employeePortalGuard: CanActivateFn = () =>
  isEmployeePortal ? true : inject(Router).createUrlTree(['/track']);
