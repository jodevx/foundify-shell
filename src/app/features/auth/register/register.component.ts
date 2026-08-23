import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { RegisterRequest, Gender } from '../../../core/interfaces/auth.interface';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss']
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);

  readonly errorMessage = signal<string>('');
  readonly selectedPhotoName = signal<string>('');
  private selectedPhotoFile: File | undefined;

  readonly registerForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    firstName: ['', Validators.required],
    secondName: [''],
    firstLastName: ['', Validators.required],
    secondLastName: ['', Validators.required],
    gender: ['' as Gender | '', Validators.required],
  });

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.errorMessage.set('');

    const rawValue = this.registerForm.getRawValue();
    const payload: RegisterRequest = {
      email: rawValue.email,
      password: rawValue.password,
      firstName: rawValue.firstName,
      firstLastName: rawValue.firstLastName,
      secondLastName: rawValue.secondLastName,
      gender: rawValue.gender as Gender,
      ...(rawValue.secondName ? { secondName: rawValue.secondName } : {}),
      ...(this.selectedPhotoFile ? { profilePhotoFile: this.selectedPhotoFile } : {})
    };

    this.authService.register(payload).subscribe({
      next: (response) => {
        if (response.accessToken) {
          // Confirmación de email desactivada: ir directo a items
          this.router.navigate(['/items']);
        } else {
          // Confirmación de email activa: mostrar aviso en login
          this.router.navigate(['/login'], {
            queryParams: { registered: 'confirm-email' }
          });
        }
      },
      error: (error) => {
        const msg: string = (error?.message ?? '').toLowerCase();
        if (msg.includes('already registered') || msg.includes('already been registered')) {
          this.errorMessage.set('Este email ya está registrado');
        } else if (msg.includes('password') && msg.includes('weak')) {
          this.errorMessage.set('La contraseña es demasiado débil. Usa al menos 8 caracteres con letras y números.');
        } else {
          this.errorMessage.set('Error al registrarte. Intenta de nuevo.');
        }
      }
    });
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }

  onProfilePhotoSelected(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0];

    if (!file) {
      this.selectedPhotoFile = undefined;
      this.selectedPhotoName.set('');
      return;
    }

    this.selectedPhotoFile = file;
    this.selectedPhotoName.set(file.name);
  }
}
