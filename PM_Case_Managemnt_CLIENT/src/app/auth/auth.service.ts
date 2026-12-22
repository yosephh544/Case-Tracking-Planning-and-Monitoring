import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap } from 'rxjs';
import { ApiService } from '../shared/services/api.service';
import { AuthUser, LoginResponse } from '../shared/models/auth.models';
import { hashPassword } from './hash';

// Office (employee) session. The access token lives in memory only; the refresh token
// is an HttpOnly cookie the browser sends to /api/v1/auth, so scripts can read neither from storage.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly token = signal<string | null>(null);
  readonly user = signal<AuthUser | null>(null);
  readonly isAuthenticated = computed(() => this.user() !== null);

  private refreshInFlight: Observable<boolean> | null = null;
  private restoreAttempted = false;

  accessToken(): string | null {
    return this.token();
  }

  hasPermission(permission: string): boolean {
    return this.user()?.permissions.includes(permission) ?? false;
  }

  async login(username: string, password: string): Promise<AuthUser> {
    const passwordHash = await hashPassword(password);
    const res = await firstValueFrom(
      this.api.post<LoginResponse>('/v1/auth/login', { username: username.trim(), passwordHash }),
    );
    this.setSession(res);
    return res.user;
  }

  // The API answers with a fresh session that no longer carries the must-change flag.
  async changePassword(current: string, next: string): Promise<void> {
    const [currentPasswordHash, newPasswordHash] = await Promise.all([hashPassword(current), hashPassword(next)]);
    const res = await firstValueFrom(
      this.api.post<LoginResponse>('/v1/auth/change-password', { currentPasswordHash, newPasswordHash }),
    );
    this.setSession(res);
  }

  // One refresh at a time: parallel 401s share the same call.
  refresh(): Observable<boolean> {
    this.refreshInFlight ??= this.api.post<LoginResponse>('/v1/auth/refresh').pipe(
      tap((res) => this.setSession(res)),
      map(() => true),
      catchError(() => {
        this.clear();
        return of(false);
      }),
      finalize(() => (this.refreshInFlight = null)),
      shareReplay(1),
    );
    return this.refreshInFlight;
  }

  // After a page reload the memory token is gone; try the refresh cookie once.
  async ensureSession(): Promise<boolean> {
    if (this.isAuthenticated()) return true;
    if (this.restoreAttempted) return false;
    this.restoreAttempted = true;
    return firstValueFrom(this.refresh());
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.api.post('/v1/auth/logout'));
    } finally {
      this.clear();
      await this.router.navigate(['/office/login']);
    }
  }

  clear(): void {
    this.token.set(null);
    this.user.set(null);
  }

  private setSession(res: LoginResponse): void {
    this.token.set(res.accessToken);
    this.user.set(res.user);
    this.restoreAttempted = true;
  }
}
