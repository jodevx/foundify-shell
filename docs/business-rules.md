# Foundify — Reglas de negocio

> Lo que no se puede inferir leyendo el código. Fuente: `foundify-back/supabase/schema.sql`
> (RLS y constraints) + lógica de `item-detail.component.ts` y los servicios de `core/services`.
> Actualizar este doc cuando cambie alguna regla, como parte del mismo PR.

---

## Registro y acceso

-- Autenticación vía Supabase Auth (email + password). El JWT de Supabase se reutiliza como
  Bearer token contra el backend FastAPI.
- Al registrarse se crea automáticamente una fila en `profiles` (trigger `handle_new_user`),
  con nombre, apellidos y género tomados del `raw_user_meta_data` del sign up.
- Rutas protegidas por `authGuard`; `noAuthGuard` saca de `/login` a quien ya tiene sesión;
  `rootGuard` decide a dónde va `/` según haya sesión o no.

---

## Publicación de objetos (`items`)

Un `item` es de uno de dos tipos, y el tipo determina el flujo completo (estados, textos de UI,
y quién puede "reclamar"):

| Tipo | Significado | Quién publica |
|---|---|---|
| `lost_item` | "Perdí algo" — el dueño busca su objeto | La persona que perdió el objeto |
| `found_item` | "Encontré algo" — alguien quiere devolverlo | Quien encontró el objeto |

- Al crear un item, el `status` inicial se asigna automáticamente según el tipo (no lo elige el
  usuario): `lost_item` → `reportado_perdido`, `found_item` → `reportado_encontrado`.
- Borrado es **soft delete** (`deleted = true`), nunca se elimina la fila. Los listados y el
  detalle siempre filtran `deleted = false`.
- Solo el dueño (`user_id = auth.uid()`) puede editar o cambiar el estado de su item (RLS
  `items_update`). El frontend además solo muestra "Editar" mientras el item sigue en su estado
  inicial (`canEditItem()` en `item-detail.component.ts`) — una vez que cambia de estado, ya no
  se edita el contenido, solo se transiciona de estado.

---

## Estados y transiciones

Cada tipo tiene su propia máquina de estados (`ALLOWED_TRANSITIONS` en `item-detail.component.ts`);
no se pueden mezclar estados entre tipos:

**`lost_item`**
```
reportado_perdido ⇄ recuperado
reportado_perdido ⇄ cerrado_sin_recuperar
```

**`found_item`**
```
reportado_encontrado ⇄ devuelto_propietario
reportado_encontrado ⇄ entregado_autoridad
reportado_encontrado ⇄ cerrado_sin_reclamo
```

- Todas las transiciones son reversibles hacia el estado inicial ("reabrir publicación"), pero
  no hay saltos directos entre estados no-iniciales (p. ej. `recuperado` → `entregado_autoridad`
  no existe).
- `en_validacion` existe en el enum de estados pero no tiene transiciones definidas todavía
  (reservado para un flujo futuro, no usarlo como estado alcanzable hoy).
- Solo el dueño del item puede cambiar su estado; el listado de transiciones disponibles se
  calcula en el frontend (`allowedTransitions()`), no hay endpoint separado — es un `update`
  normal sobre `items.status`.

---

## Reclamaciones (`claims`)

Un `claim` es el mensaje que un tercero (no el dueño) envía sobre un item. El texto de UI
("aviso" vs "reclamo") cambia según el tipo de item, pero el modelo de datos es el mismo:

| Tipo de item | Quién reclama | Etiqueta UI | Significado |
|---|---|---|---|
| `lost_item` | quien encontró el objeto | **aviso** | "Yo lo tengo, te lo devuelvo" |
| `found_item` | quien perdió el objeto | **reclamo** | "Creo que es mío" |

- Un item solo admite claims mientras está en su estado inicial (`reportado_perdido` o
  `reportado_encontrado` — ver `CLAIMABLE_STATUSES`). Una vez que el dueño cambia el estado
  (por ejemplo a `recuperado`), ya no se puede reclamar.
- Ciclo de vida de un claim: `pendiente → aceptado | rechazado`, o `pendiente → cancelado` si
  lo cancela el propio reclamante. No hay otras transiciones.
- Quién puede modificar un claim:
  - El **dueño del item** puede aceptar/rechazar (`claims_update_owner`, método `manage()`).
  - El **reclamante** puede cancelar su propio claim (`claims_update_claimant`, método `cancel()`).
- La bandeja de entrada (`get_inbox_for_user` RPC) solo devuelve claims con `status = 'pendiente'`
  sobre items del usuario autenticado — los ya resueltos no aparecen ahí.

---

## Permisos y roles (RLS en Supabase)

No hay roles de aplicación (admin/user); todo el control de acceso es por **ownership**, vía
Row Level Security en Postgres:

| Tabla | Regla |
|---|---|
| `profiles` | Lectura pública; solo el propio usuario edita su fila. |
| `categories` | Solo lectura, pública (seed fijo, no editable desde la app). |
| `items` | Lectura pública de no-eliminados; insert/update solo por el dueño (`user_id`). |
| `claims` | Ve sus propios claims el reclamante, y el dueño del item ve los que le llegan. Insert solo como uno mismo (`claimant_id`); update por el dueño del item o por el propio reclamante. |

Como la seguridad vive en RLS (Postgres), **no confiar en validaciones solo del frontend** —
cualquier regla nueva de acceso debe reflejarse también en `foundify-back/supabase/schema.sql`.
