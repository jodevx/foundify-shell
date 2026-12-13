# Resumen de arquitectura de Foundify

## 1. Propósito

Foundify permite publicar objetos perdidos o encontrados y gestionar reclamaciones o avisos sobre ellos.

La aplicación está dividida en tres repositorios:

- **`foundify-shell`**: aplicación web en Angular 20.
- **`foundify-back`**: API REST en NestJS.
- **`foundify-ds`**: sistema de diseño construido con Stencil y Web Components.

## 2. Frontend: `foundify-shell`

Está desarrollado con:

- Angular 20 standalone.
- Signals.
- Detección de cambios zoneless.
- Rutas lazy-loaded.
- Guards funcionales.

Estructura principal:

- `src/app/features`: login, registro, publicaciones y reclamaciones.
- `src/app/core/services`: comunicación con el backend.
- `src/app/core/guards`: protección de rutas.
- `src/app/core/interceptors`: autenticación automática.
- `src/environments`: URL de la API.

La conexión local se configura en `src/environments/environment.ts`, actualmente con `http://localhost:3001`.

## 3. Autenticación

Foundify usa JWT con dos tipos de token.

### Access token

- Es un JWT firmado.
- Se devuelve al frontend.
- Se mantiene solamente en memoria mediante un Signal.
- No se almacena en `localStorage`.
- Se envía como `Authorization: Bearer <token>`.

Su gestión está en `src/app/core/services/auth.service.ts`.

### Refresh token

- Es un token aleatorio.
- El backend guarda únicamente su hash SHA-256.
- Se almacena como un registro `RefreshToken` mediante Prisma.
- Se guarda en una cookie `HttpOnly`.
- Se rota y revoca cuando se solicita un refresh.
- Tiene una duración configurable, de 30 días por defecto.

La cookie se configura en `foundify-back/src/auth/auth.controller.ts`.

### Flujo de autenticación

1. El usuario inicia sesión o se registra.
2. El frontend llama a `/auth/login` o `/auth/register` con `withCredentials: true`.
3. El backend valida las credenciales con bcrypt y crea los tokens.
4. Devuelve el access token en el JSON.
5. Establece el refresh token en la cookie `refresh_token`.
6. `authInterceptor` agrega automáticamente el JWT a las peticiones posteriores.
7. Si la API responde con `401`, intenta renovar la sesión mediante `/auth/refresh`.
8. Si el refresh falla, limpia la sesión y redirige a `/login`.

Al iniciar Angular, `APP_INITIALIZER` intenta restaurar la sesión mediante la cookie antes de evaluar los guards. Esto se configura en `src/app/app.config.ts`.

## 4. Backend: `foundify-back`

La API REST utiliza:

- NestJS.
- Prisma.
- PostgreSQL.
- Passport/JWT.
- DTO y `class-validator`.
- Helmet, CORS y rate limiting.

Módulos principales:

- `auth`: registro, login, refresh y logout.
- `items`: publicaciones de objetos perdidos y encontrados.
- `claims`: avisos o reclamaciones.
- `profiles`: actualización del perfil.
- `categories`: categorías disponibles.
- `files`: generación de URLs para subir archivos.
- `prisma`: acceso a la base de datos.

La configuración principal está en `src/app.module.ts` y el bootstrap en `src/main.ts`.

La autorización no depende de RLS del frontend. Se valida en los servicios NestJS comprobando que el usuario sea propietario del recurso o tenga el permiso requerido.

## 5. Conexión entre Angular y NestJS

Los servicios del frontend consumen estos endpoints REST:

- `AuthService` → `/auth/*`
- `ItemsService` → `/items/*`
- `ClaimsService` → `/claims/*`
- `CategoriesService` → `/categories`
- `FileUploadService` → `/files/presign`

El backend habilita CORS para el origen configurado en `CORS_ORIGIN`, permite credenciales y usa cookies para mantener el refresh token.

Para la carga de imágenes:

1. Angular solicita una URL prefirmada.
2. El backend devuelve una URL autorizada.
3. Angular sube el archivo directamente al almacenamiento.

## 6. Design System: `foundify-ds`

`foundify-ds` contiene los Web Components reutilizables construidos con Stencil, entre ellos:

- Botones.
- Inputs y textareas.
- Selects.
- Checkboxes, radios y switches.
- Avatares.
- Tags y badges.
- Spinners.

Los componentes se encuentran en:

- `src/components/atoms`
- `src/components/molecules`
- `src/components/organisms`
- `src/components/templates`

`stencil.config.ts` genera:

- La distribución principal.
- Custom Elements.
- Documentación.
- Una versión para desarrollo en `www`.

El paquete se publica en GitHub Packages como `@jodevx/foundify-ds`.

### Integración con Angular

Angular instala el paquete desde `package.json` como `@jodevx/foundify-ds`.

El registro de los componentes se realiza en `foundify-shell/src/main.ts`:

1. Se importa `defineCustomElements` desde `@jodevx/foundify-ds/loader`.
2. Se ejecuta `defineCustomElements(window)`.
3. Después se inicia Angular.

Los componentes quedan preparados para utilizarse como elementos personalizados dentro de las plantillas Angular. Su adopción en las pantallas del shell todavía está en progreso.

## 7. Reglas principales de negocio

Existen dos tipos de publicación:

- **`lost_item`**: objeto perdido.
- **`found_item`**: objeto encontrado.

Para un `lost_item`, un tercero puede enviar un **aviso** indicando que encontró el objeto. Para un `found_item`, un tercero puede enviar un **reclamo** indicando que le pertenece.

Los cambios de estado están controlados y no se permiten transiciones arbitrarias. El propietario de la publicación puede aceptar, rechazar o completar las acciones permitidas, mientras que el backend valida cada permiso y transición.

Las reglas detalladas se documentan en `docs/business-rules.md` y la arquitectura frontend en `docs/architecture-frontend.md`.
