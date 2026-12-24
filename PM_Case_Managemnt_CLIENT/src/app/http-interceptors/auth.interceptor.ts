import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { PublicAccessService } from '../auth/public-access.service';

const AUTH_PATH = `${environment.apiUrl}/v1/auth/`;
const PUBLIC_PATH = `${environment.apiUrl}/v1/public/`;
const PUBLIC_VERIFY_PATH = `${PUBLIC_PATH}auth/verify`;
const PUBLIC_CASES_PATH = `${environment.apiUrl}/v1/public/cases/`;

// Adds the right bearer token to our own API calls only (never to other hosts),
// sends the refresh cookie only to the auth routes, and retries once after a silent refresh.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);

  const auth = inject(AuthService);
  const publicAccess = inject(PublicAccessService);
  const router = inject(Router);
  const isAuthRoute = req.url.startsWith(AUTH_PATH);
  const isPublic = req.url.startsWith(PUBLIC_PATH);

  const withToken = (r: HttpRequest<unknown>, token: string | null) =>
    r.clone({
      withCredentials: isAuthRoute,
      setHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    });

  const token = isPublic
    ? req.url === PUBLIC_VERIFY_PATH
      ? null
      : publicAccess.token()
    : auth.accessToken();
  return next(withToken(req, token)).pipe(
    catchError((err: unknown) => {
      const expired = err instanceof HttpErrorResponse && err.status === 401;
      if (!expired || isAuthRoute) return throwError(() => err);
      if (isPublic) {
        if (req.url.startsWith(PUBLIC_CASES_PATH)) {
          publicAccess.clear();
          void router.navigate(['/track']);
        }
        return throwError(() => err);
      }
      if (!token) return throwError(() => err);

      return auth.refresh().pipe(
        switchMap((ok) => {
          if (ok) return next(withToken(req, auth.accessToken()));
          void router.navigate(['/office/login'], { queryParams: { returnUrl: router.url } });
          return throwError(() => err);
        }),
      );
    }),
  );
};
