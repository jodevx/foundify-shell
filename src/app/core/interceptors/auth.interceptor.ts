import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Agrega el access token como Bearer a todas las peticiones HTTP.
 * En 401 intenta un refresh silencioso (cookie httpOnly) y reintenta una vez
 * antes de forzar logout.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();
  const isAuthEndpoint = req.url.includes('/auth/');

  const outgoing = token
    ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) })
    : req;

  return next(outgoing).pipe(
    catchError((error) => {
      if (error?.status !== 401 || isAuthEndpoint) {
        return throwError(() => error);
      }

      return from(authService.refreshSession()).pipe(
        switchMap((session) => {
          const retried = req.clone({
            headers: req.headers.set('Authorization', `Bearer ${session.accessToken}`),
          });
          return next(retried);
        }),
        catchError((refreshError) => {
          authService.handleUnauthorized();
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
