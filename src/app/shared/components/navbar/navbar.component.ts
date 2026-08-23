import { Component, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ClaimsService } from '../../../core/services/claims.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss']
})
export class NavbarComponent {
  readonly authService = inject(AuthService);
  readonly claimsService = inject(ClaimsService);
  readonly inboxCount = signal(0);

  constructor() {
    effect(() => {
      if (!this.authService.isAuthenticated()) {
        this.inboxCount.set(0);
        return;
      }

      this.claimsService.getInboxCount().subscribe({
        next: (count) => this.inboxCount.set(count),
        error: () => this.inboxCount.set(0),
      });
    });
  }
  
  onLogout(): void {
    if (confirm('¿Estás seguro de que quieres cerrar sesión?')) {
      this.authService.logout().subscribe();
    }
  }
}
