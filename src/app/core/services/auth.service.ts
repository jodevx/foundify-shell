import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthUser,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
  RegisterRequest,
} from '../interfaces/auth.interface';
import { FileUploadService } from './file-upload.service';

interface SessionResponse {
  accessToken: string;
  user: AuthUser;
}

const API = `${environment.apiBaseUrl}/auth`;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly fileUploadService = inject(FileUploadService);

  private readonly currentUserSignal = signal<AuthUser | null>(null);
  private readonly currentTokenSignal = signal<string | null>(null);
  private readonly isLoadingSignal = signal<boolean>(false);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);
  readonly isLoading = this.isLoadingSignal.asReadonly();

  /**
   * Intenta restaurar la sesión vía refresh silencioso (cookie httpOnly) antes de que
   * cualquier guard se evalúe. Llamado desde APP_INITIALIZER.
   */
  async initialize(): Promise<void> {
    try {
      await this.refreshSession();
    } catch {
      // Sin sesión previa válida: se queda como no autenticado, sin redirigir.
    }
  }

  login(credentials: LoginRequest): Observable<LoginResponse> {
    this.isLoadingSignal.set(true);
    return this.http
      .post<SessionResponse>(`${API}/login`, credentials, { withCredentials: true })
      .pipe(
        map((session) => {
          this.applySession(session);
          this.isLoadingSignal.set(false);
          return { accessToken: session.accessToken };
        }),
        catchError((err) => {
          this.isLoadingSignal.set(false);
          return throwError(() => err);
        }),
      );
  }

  register(payload: RegisterRequest): Observable<LoginResponse> {
    this.isLoadingSignal.set(true);
    const { profilePhotoFile, ...body } = payload;

    return this.http
      .post<SessionResponse>(`${API}/register`, body, { withCredentials: true })
      .pipe(
        switchMap((session) => {
          this.applySession(session);
          if (!profilePhotoFile) {
            this.isLoadingSignal.set(false);
            return of({ accessToken: session.accessToken });
          }
          return this.fileUploadService
            .upload('avatars', profilePhotoFile, session.accessToken)
            .pipe(
              switchMap((photoUrl) =>
                this.http.patch(`${environment.apiBaseUrl}/profiles/me`, { photoUrl }),
              ),
              map(() => {
                this.isLoadingSignal.set(false);
                return { accessToken: session.accessToken };
              }),
              catchError(() => {
                // Si falla la subida, el registro sigue siendo válido sin foto.
                this.isLoadingSignal.set(false);
                return of({ accessToken: session.accessToken });
              }),
            );
        }),
        catchError((err) => {
          this.isLoadingSignal.set(false);
          return throwError(() => err);
        }),
      );
  }

  logout(): Observable<LogoutResponse> {
    this.isLoadingSignal.set(true);
    return this.http.post<{ message: string }>(`${API}/logout`, {}, { withCredentials: true }).pipe(
      tap(() => {
        this.isLoadingSignal.set(false);
        this.clearSession();
        this.router.navigate(['/login']);
      }),
      catchError((err) => {
        this.isLoadingSignal.set(false);
        this.clearSession();
        this.router.navigate(['/login']);
        return throwError(() => err);
      }),
    );
  }

  /** Intercambia la cookie de refresh por un access token nuevo (rotación incluida). */
  refreshSession(): Promise<SessionResponse> {
    return new Promise((resolve, reject) => {
      this.http
        .post<SessionResponse>(`${API}/refresh`, {}, { withCredentials: true })
        .subscribe({
          next: (session) => {
            this.applySession(session);
            resolve(session);
          },
          error: (err) => {
            this.clearSession();
            reject(err);
          },
        });
    });
  }

  /** Devuelve el access token en memoria para el interceptor HTTP. */
  getToken(): string | null {
    return this.currentTokenSignal();
  }

  handleUnauthorized(): void {
    this.clearSession();
    this.router.navigate(['/login']);
  }

  private applySession(session: SessionResponse): void {
    this.currentUserSignal.set(session.user);
    this.currentTokenSignal.set(session.accessToken);
  }

  private clearSession(): void {
    this.currentUserSignal.set(null);
    this.currentTokenSignal.set(null);
  }
}
