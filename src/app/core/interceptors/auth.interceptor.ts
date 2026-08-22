import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Agrega el JWT de Supabase como Bearer token a todas las peticiones HTTP.
 * Auth ya no pasa por HttpClient — no hay rutas que excluir.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  const outgoing = token
    ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) })
    : req;

  return next(outgoing).pipe(
    catchError((error) => {
      if (error?.status === 401) {
        authService.handleUnauthorized();
      }
      return throwError(() => error);
    })
  );
};
