import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiError, ApiResponse, PagedRequest, PagedResult } from '../models/api-response';

type QueryValue = string | number | boolean | null | undefined;

// Talks to the API, unwraps ApiResponse<T> and turns every failure into an ApiError.
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  get<T>(path: string, query?: Record<string, QueryValue>): Observable<T> {
    return this.unwrap(this.http.get<ApiResponse<T>>(this.url(path), { params: toParams(query) }));
  }

  getPaged<T>(path: string, request: PagedRequest & Record<string, QueryValue>): Observable<PagedResult<T>> {
    return this.get<PagedResult<T>>(path, request);
  }

  post<T>(path: string, body: unknown = {}, headers?: HttpHeaders): Observable<T> {
    return this.unwrap(this.http.post<ApiResponse<T>>(this.url(path), body, { headers }));
  }

  put<T>(path: string, body: unknown = {}): Observable<T> {
    return this.unwrap(this.http.put<ApiResponse<T>>(this.url(path), body));
  }

  patch<T>(path: string, body: unknown = {}): Observable<T> {
    return this.unwrap(this.http.patch<ApiResponse<T>>(this.url(path), body));
  }

  delete<T>(path: string): Observable<T> {
    return this.unwrap(this.http.delete<ApiResponse<T>>(this.url(path)));
  }

  // Raw file download (e.g. a case document); the auth interceptor still attaches the token.
  download(path: string): Observable<Blob> {
    return this.http
      .get(this.url(path), { responseType: 'blob' })
      .pipe(catchError((err: unknown) => throwError(() => toApiError(err))));
  }

  private url(path: string): string {
    return `${environment.apiUrl}${path}`;
  }

  private unwrap<T>(source: Observable<ApiResponse<T>>): Observable<T> {
    return source.pipe(
      map((res) => {
        if (!res.success) throw new ApiError(res.message, 200, res.errors);
        return res.data as T;
      }),
      catchError((err: unknown) => throwError(() => toApiError(err))),
    );
  }
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof HttpErrorResponse) {
    const body = err.error as Partial<ApiResponse<unknown>> | null;
    if (body && typeof body.message === 'string') return new ApiError(body.message, err.status, body.errors ?? null);
    if (err.status === 0) return new ApiError('Unable to reach the server. Check your connection and try again.', 0);
    return new ApiError('Something went wrong. Please try again.', err.status);
  }
  return new ApiError('Something went wrong. Please try again.', 0);
}

function toParams(query?: Record<string, QueryValue>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
  }
  return params;
}
