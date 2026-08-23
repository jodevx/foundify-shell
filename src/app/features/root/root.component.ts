import { Component, inject, effect } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

/**
 * Componente raíz que redirige según el estado de autenticación
 * - Autenticado: /items
 * - No autenticado: /login
 */
@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './root.component.html',
  styleUrls: ['./root.component.scss']
})
export class RootComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  // Field initializer → injection context garantizado
  private readonly _redirect = effect(() => {
    const isAuth = this.authService.isAuthenticated();
    Promise.resolve().then(() => {
      if (isAuth) {
        this.router.navigate(['/items'], { replaceUrl: true });
      } else {
        this.router.navigate(['/login'], { replaceUrl: true });
      }
    });
  });
}

