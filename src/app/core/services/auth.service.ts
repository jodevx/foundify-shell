import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';
import { supabase } from '../supabase/supabase.client';
import {
  AuthUser,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
  RegisterRequest,
} from '../interfaces/auth.interface';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);

  private readonly currentUserSignal = signal<AuthUser | null>(null);
  private readonly currentTokenSignal = signal<string | null>(null);
  private readonly isLoadingSignal = signal<boolean>(false);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);
  readonly isLoading = this.isLoadingSignal.asReadonly();

  /**
   * Inicializa la sesión desde Supabase y registra el listener de auth state.
   * Llamado desde APP_INITIALIZER para que getSession() resuelva antes de
   * que el router evalúe cualquier guard.
   */
  async initialize(): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      this.currentUserSignal.set({ id: session.user.id, email: session.user.email! });
      this.currentTokenSignal.set(session.access_token);
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        this.currentUserSignal.set({ id: session.user.id, email: session.user.email! });
        this.currentTokenSignal.set(session.access_token);
      } else {
        this.currentUserSignal.set(null);
        this.currentTokenSignal.set(null);
      }
    });
  }

  login(credentials: LoginRequest): Observable<LoginResponse> {
    this.isLoadingSignal.set(true);
    return from(
      supabase.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password,
      })
    ).pipe(
      map(({ data, error }) => {
        this.isLoadingSignal.set(false);
        if (error) throw error;
        return { accessToken: data.session!.access_token };
      }),
      catchError((err) => {
        this.isLoadingSignal.set(false);
        return throwError(() => err);
      })
    );
  }

  register(payload: RegisterRequest): Observable<LoginResponse> {
    this.isLoadingSignal.set(true);
    return from(
      supabase.auth.signUp({
        email: payload.email,
        password: payload.password,
        options: {
          data: {
            firstName:      payload.firstName,
            secondName:     payload.secondName ?? null,
            firstLastName:  payload.firstLastName,
            secondLastName: payload.secondLastName,
            gender:         payload.gender,
          },
        },
      })
    ).pipe(
      switchMap(({ data, error }) => {
        if (error) throw error;
        // Actualizar señales de inmediato cuando hay sesión (confirmación desactivada)
        if (data.session) {
          this.currentUserSignal.set({ id: data.session.user.id, email: data.session.user.email! });
          this.currentTokenSignal.set(data.session.access_token);
        }
        const userId      = data.user!.id;
        const accessToken = data.session?.access_token ?? '';

        if (!payload.profilePhotoFile) {
          this.isLoadingSignal.set(false);
          return of({ accessToken });
        }

        // Subir foto de perfil a Supabase Storage y actualizar profiles
        return from(this.uploadAndLinkAvatar(userId, payload.profilePhotoFile)).pipe(
          map(() => {
            this.isLoadingSignal.set(false);
            return { accessToken };
          }),
          catchError(() => {
            // Si falla la subida, el registro sigue siendo válido sin foto
            this.isLoadingSignal.set(false);
            return of({ accessToken });
          })
        );
      }),
      catchError((err) => {
        this.isLoadingSignal.set(false);
        return throwError(() => err);
      })
    );
  }

  /** Sube un archivo al bucket `avatars` y guarda la URL pública en el perfil. */
  private async uploadAndLinkAvatar(userId: string, file: File): Promise<void> {
    const ext  = file.name.split('.').pop() ?? 'jpg';
    const path = `${userId}/avatar.${ext}`;

    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);

    await supabase.from('profiles').update({ photo_url: publicUrl }).eq('id', userId);
  }

  logout(): Observable<LogoutResponse> {
    this.isLoadingSignal.set(true);
    return from(supabase.auth.signOut()).pipe(
      map(({ error }) => {
        this.isLoadingSignal.set(false);
        if (error) throw error;
        this.router.navigate(['/login']);
        return { message: 'Logout successful' };
      }),
      catchError((err) => {
        this.isLoadingSignal.set(false);
        this.router.navigate(['/login']);
        return throwError(() => err);
      })
    );
  }

  /** Devuelve el JWT de Supabase para el interceptor HTTP. */
  getToken(): string | null {
    return this.currentTokenSignal();
  }

  handleUnauthorized(): void {
    supabase.auth.signOut();
    this.currentUserSignal.set(null);
    this.currentTokenSignal.set(null);
    this.router.navigate(['/login']);
  }
}
