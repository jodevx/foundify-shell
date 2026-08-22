import { APP_INITIALIZER, ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { AuthService } from './core/services/auth.service';
import { AuthRedirectService } from './core/services/auth-redirect.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    {
      provide: APP_INITIALIZER,
      // initialize() resuelve la sesión antes de que los guards se evalúen;
      // luego init() registra el listener de redirección por ruta.
      useFactory: (authService: AuthService, authRedirectService: AuthRedirectService) =>
        async () => {
          await authService.initialize();
          await authRedirectService.init();
        },
      deps: [AuthService, AuthRedirectService],
      multi: true,
    },
  ],
};
