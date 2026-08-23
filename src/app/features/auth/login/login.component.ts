import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly authService = inject(AuthService);
  
  readonly errorMessage = signal<string>('');
  readonly infoMessage = signal<string>('');

  constructor() {
    const registered = this.route.snapshot.queryParams['registered'];
    if (registered === 'confirm-email') {
      this.infoMessage.set('✅ Cuenta creada. Revisa tu bandeja de entrada y confirma tu email para iniciar sesión.');
    }
  }
  
  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });
  
  onSubmit(): void {
    if (this.loginForm.invalid) {
      return;
    }
    
    this.errorMessage.set('');
    const credentials = this.loginForm.getRawValue();
    
    this.authService.login(credentials).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
        this.router.navigate([returnUrl]);
      },
      error: (error) => {
        const msg: string = (error?.message ?? '').toLowerCase();
        if (msg.includes('email not confirmed')) {
          this.errorMessage.set('Debes confirmar tu email antes de iniciar sesión. Revisa tu bandeja de entrada.');
        } else if (error?.status === 400 || error?.status === 401 || msg.includes('invalid login') || msg.includes('invalid credentials')) {
          this.errorMessage.set('Email o contraseña incorrectos');
        } else {
          this.errorMessage.set('Error al iniciar sesión. Intenta de nuevo.');
        }
      },
    });
  }

  goToRegister(): void {
    this.router.navigate(['/register']);
  }
}
