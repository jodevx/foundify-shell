# Foundify — Arquitectura Frontend

> Documento vivo.
> Última actualización: 2026-11-20

---

## Stack principal

| Tecnología | Versión | Rol |
|---|---|---|
| Angular | 20 | Framework principal (standalone components, zoneless) |
| NestJS (`foundify-back`) | 10 | API REST (Auth, items, claims, categories, files) |
| RxJS | ~7.8 | Gestión de streams y observables |
| Angular Signals | built-in | Estado reactivo sin Zone.js |

---

## Repositorios / puertos

| Repo | Puerto | Rol |
|---|---|---|
| `foundify-shell` | 4200 | Host MFE — routing, auth, navbar, shell |
| `foundify-back` | 3000 | API REST NestJS (Auth, items, claims, categories, files) |
| *(futuro remote)* | 4201 | Remote MFE a definir |

---

## Estructura de carpetas relevante

```
src/app/
├── core/
│   ├── guards/
│   │   └── auth.guard.ts          ← authGuard, noAuthGuard, rootGuard
│   ├── interceptors/
│   │   └── auth.interceptor.ts    ← Agrega Bearer token a llamadas HTTP
│   ├── interfaces/
│   │   ├── auth.interface.ts      ← LoginRequest, RegisterRequest, AuthUser…
│   │   └── item.interface.ts
│   ├── services/
│   │   ├── auth.service.ts        ← ✅ Login/registro/sesión contra NestJS (access+refresh)
│   │   ├── auth-redirect.service.ts
│   │   ├── items.service.ts       ← ✅ Implementado
│   │   ├── categories.service.ts  ← ✅ Implementado
│   │   ├── claims.service.ts      ← ✅ Implementado
│   │   └── file-upload.service.ts ← ✅ Sube fotos directo a storage vía URL prefirmada
├── features/
│   ├── auth/login/                ← LoginComponent
│   ├── auth/register/             ← RegisterComponent
│   ├── items/                     ← items-list, item-detail, item-form
│   ├── claims/inbox/              ← InboxComponent
│   └── root/                      ← RootComponent (redirige según auth)
└── shared/components/navbar/      ← NavbarComponent
```

---

## Flujo de autenticación (access token + refresh token)

```
Bootstrap Angular
    │
    └── APP_INITIALIZER
            │
            ├── authService.initialize()     ← POST /auth/refresh (cookie) → puebla signals
            └── authRedirectService.init()   ← escucha NavigationEnd

Usuario navega a /
    │
    └── rootGuard → authService.isAuthenticated()
            ├── true  → /items
            └── false → /login

LoginComponent
    └── authService.login({ email, password })
            └── POST /auth/login (withCredentials)
                    ├── ok  → accessToken en memoria + cookie refresh_token (httpOnly) → router navega
                    └── err → errorMessage signal → se muestra en template
```

### Señales y estado reactivo

| Signal | Tipo | Descripción |
|---|---|---|
| `currentUser` | `AuthUser \| null` | Usuario autenticado o null |
| `isAuthenticated` | `boolean` (computed) | Derivado de currentUser |
| `isLoading` | `boolean` | Estado de carga durante operaciones async |
| *(privado)* `currentToken` | `string \| null` | Access token JWT para el interceptor HTTP |

### Persistencia de sesión

El access token vive **solo en memoria** (signal), nunca en `localStorage` (mitiga robo por XSS).
La sesión persiste entre refrescos de página vía el refresh token, guardado por el backend como
cookie `httpOnly; SameSite=Lax` con alcance `path=/auth` — el frontend nunca lee ni escribe esa
cookie directamente. Al arrancar, `initialize()` llama `POST /auth/refresh` (silent refresh) antes
de que los guards se activen.

---

## Interceptor HTTP

`auth.interceptor.ts` agrega `Authorization: Bearer <accessToken>` a las peticiones salientes.
En una respuesta 401 (fuera de `/auth/*`) intenta un refresh silencioso una vez y reintenta la
petición original; si el refresh también falla, fuerza logout (`handleUnauthorized()`).

---

## Guards

| Guard | Comportamiento |
|---|---|
| `authGuard` | Requiere auth → redirige a `/login` si no autenticado |
| `noAuthGuard` | Solo para no-autenticados → redirige a `/items` si ya hay sesión |
| `rootGuard` | En `/` → redirige según estado de auth |

---


## Estado de integración

| Módulo | Estado | Notas |
|---|---|---|
| Auth (login/register/logout/refresh) | ✅ Implementado | `AuthService` contra NestJS (`foundify-back`) |
| Categories | ✅ Implementado | `CategoriesService` vía `GET /categories` |
| Items | ✅ Implementado | `ItemsService` vía REST; foto vía `FileUploadService` |
| Claims + Inbox | ✅ Implementado | `ClaimsService` vía REST (`GET /claims/inbox`) |
| Nombre usuario en items | 🔲 Pendiente | Backend aún no hace join items→user en el listado |
| OAuth (Google, etc.) | 🔲 Pendiente | No implementado en `foundify-back` todavía |

---

## Configuración API/Backend

- **`apiBaseUrl`**: definido en `src/environments/environment.ts` (dev) y
  `environment.prod.ts` (prod), swapeado por `fileReplacements` en `angular.json`.
- El frontend no guarda credenciales ni secretos — el access token vive en memoria y el refresh
  token es una cookie `httpOnly` que el backend controla por completo.
- Subida de archivos: `FileUploadService` pide una URL prefirmada a `POST /files/presign` y sube
  el archivo directo al storage (Cloudflare R2) con `fetch` (fuera del interceptor, para no
  adjuntar el Bearer token de la app a una URL de terceros).

---

## Decisiones de diseño

- **Zoneless + Signals**: el estado de auth se gestiona con `signal<>` y `computed()`, sin necesidad de Zone.js ni BehaviorSubject.
- **APP_INITIALIZER**: garantiza que el refresh silencioso resuelve antes de que cualquier guard se evalúe, evitando redirects falsos al refrescar.
- **Access token en memoria, refresh token en cookie httpOnly**: evita exponer tokens a XSS vía `localStorage`; el interceptor reintenta una vez tras un 401 antes de forzar logout.
- **Interfaz pública de AuthService inalterada**: `login()`, `register()`, `logout()`, `isAuthenticated`, `currentUser`, `getToken()` mantienen la misma firma → todos los componentes y guards sin cambios.
