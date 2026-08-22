# Foundify — Arquitectura Frontend

> Documento vivo.
> Última actualización: 2026-08-16

---

## Stack principal

| Tecnología | Versión | Rol |
|---|---|---|
| Angular | 20 | Framework principal (standalone components, zoneless) |
| @supabase/supabase-js | latest | Auth + acceso a datos |
| RxJS | ~7.8 | Gestión de streams y observables |
| Angular Signals | built-in | Estado reactivo sin Zone.js |

---

## Repositorios / puertos

| Repo | Puerto | Rol |
|---|---|---|
| `foundify-shell` | 4200 | Host MFE — routing, auth, navbar, shell |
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
│   │   ├── auth.service.ts        ← ✅ Implementado con Supabase
│   │   ├── auth-redirect.service.ts
│   │   ├── items.service.ts       ← ✅ Implementado (foto upload pendiente)
│   │   ├── categories.service.ts  ← ✅ Implementado
│   │   └── claims.service.ts      ← ✅ Implementado
│   └── supabase/
│       └── supabase.client.ts     ← ✅ Cliente Supabase singleton
├── features/
│   ├── auth/login/                ← LoginComponent
│   ├── auth/register/             ← RegisterComponent
│   ├── items/                     ← items-list, item-detail, item-form
│   ├── claims/inbox/              ← InboxComponent
│   └── root/                      ← RootComponent (redirige según auth)
└── shared/components/navbar/      ← NavbarComponent
```

---

## Flujo de autenticación (Paso 1 — Supabase Auth)

```
Bootstrap Angular
    │
    └── APP_INITIALIZER
            │
            ├── authService.initialize()     ← getSession() async → puebla signals
            └── authRedirectService.init()   ← escucha NavigationEnd

Usuario navega a /
    │
    └── rootGuard → authService.isAuthenticated()
            ├── true  → /items
            └── false → /login

LoginComponent
    └── authService.login({ email, password })
            └── supabase.auth.signInWithPassword()
                    ├── ok  → onAuthStateChange dispara → signals actualizados → router navega
                    └── err → errorMessage signal → se muestra en template
```

### Señales y estado reactivo

| Signal | Tipo | Descripción |
|---|---|---|
| `currentUser` | `AuthUser \| null` | Usuario autenticado o null |
| `isAuthenticated` | `boolean` (computed) | Derivado de currentUser |
| `isLoading` | `boolean` | Estado de carga durante operaciones async |
| *(privado)* `currentToken` | `string \| null` | JWT Supabase para el interceptor HTTP |

### Persistencia de sesión

Supabase SDK gestiona la sesión en `localStorage` bajo su propia clave.  
Al refrescar la página, `initialize()` llama `getSession()` antes de que los guards se activen.

---

## Interceptor HTTP

`auth.interceptor.ts` agrega `Authorization: Bearer <token>` a **todas** las peticiones HTTP salientes si hay sesión activa. El token es el JWT de Supabase, compatible con el backend FastAPI.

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
| Auth (login/register/logout) | ✅ Implementado | `AuthService` usa Supabase SDK |
| Categories | ✅ Implementado | `CategoriesService` usa Supabase PostgREST |
| Items | ✅ Implementado | `ItemsService` usa Supabase PostgREST; foto upload pendiente |
| Claims + Inbox | ✅ Implementado | `ClaimsService` usa PostgREST + RPC `get_inbox_for_user` |
| Nombre usuario en items | 🔲 Pendiente | Join items→profiles; muestra 'Usuario' mientras tanto |
| Storage de fotos | 🔲 Pendiente | Integración del servicio de almacenamiento pendiente (Cloudinary → Storage)
| OAuth (Google, etc.) | 🔲 Pendiente | `supabase.auth.signInWithOAuth()` |

---

## Configuración Supabase

- **URL proyecto**: `https://urlqxuirckmubeacxyul.supabase.co`
- **Publishable key**: en `src/app/core/supabase/supabase.client.ts` (seguro para frontend)
- **Secret key**: nunca en frontend — solo en Edge Functions o backend server-side

---

## Decisiones de diseño

- **Zoneless + Signals**: el estado de auth se gestiona con `signal<>` y `computed()`, sin necesidad de Zone.js ni BehaviorSubject.
- **APP_INITIALIZER**: garantiza que `getSession()` resuelve antes de que cualquier guard se evalúe, evitando redirects falsos al refrescar.
- **onAuthStateChange**: listener global que mantiene los signals sincronizados con cualquier cambio de sesión externo (expiración de token, signOut desde otra pestaña).
- **Interfaz pública de AuthService inalterada**: `login()`, `register()`, `logout()`, `isAuthenticated`, `currentUser`, `getToken()` mantienen la misma firma → todos los componentes y guards sin cambios.
