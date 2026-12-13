# Foundify Shell — Contexto para Copilot

## Qué es
Aplicación web para reportar y reclamar objetos perdidos/encontrados.

## Stack
- Angular 20 (standalone components, **zoneless**, Signals) como shell/host.
- Backend propio en NestJS (`foundify-back`, API REST: Auth con JWT access+refresh, items,
  claims, categories, files); ver `docs/architecture-frontend.md` para la arquitectura e
  integración con el backend.

## Módulos (`src/app/features/`)
- `auth`: login, registro, sesión (JWT access en memoria + refresh token en cookie httpOnly).
- `items`: publicar, listar y ver detalle de objetos perdidos/encontrados.
- `claims`: bandeja de entrada (`inbox`) de reclamaciones sobre los items propios.
- `root`: redirección inicial según estado de sesión.

## Antes de una tarea no trivial
1. Leer [docs/architecture-frontend.md](../docs/architecture-frontend.md) — estructura de
  carpetas, flujo de auth y guards.
2. Leer [docs/business-rules.md](../docs/business-rules.md) si la tarea toca estados de items,
   claims o permisos — esas reglas no son evidentes leyendo un solo archivo.

## Reglas
- El dominio de negocio se expresa **en español** y debe mantenerse así: estados como
  `reportado_perdido`, `en_validacion`, `pendiente`/`aceptado`/`rechazado`/`cancelado`, y los
  textos de UI "aviso" vs "reclamo" son intencionales, no traducir ni renombrar.
- Los estados de `items` y las transiciones permitidas son una máquina de estados por tipo
  (`lost_item` / `found_item`) — no inventar transiciones nuevas sin actualizar
  `docs/business-rules.md` y sin revisar `ALLOWED_TRANSITIONS` en `item-detail.component.ts`.
- La seguridad de acceso real vive en los servicios de `foundify-back` (autorización por
  ownership en NestJS, ya no en RLS de Postgres) — cualquier cambio de permisos debe reflejarse
  en ambos repos.
- Respetar la arquitectura existente (standalone + signals + zoneless); no introducir
  NgModules, Zone.js ni patrones nuevos sin justificarlo.
- Actualizar `docs/business-rules.md` o `docs/architecture-frontend.md` como parte del mismo PR
  cuando el cambio afecte esas reglas — no como tarea aparte. El workflow de CI
  `docs-sync-check.yml` **bloquea el PR** si detecta cambios en código de negocio/arquitectura
  sin el doc correspondiente actualizado — no es solo una sugerencia, falla el check.

-- **Cambio Frontend ↔ Backend:** si un cambio de frontend puede afectar datos, permisos o el
  esquema, coordina el ajuste necesario en `foundify-back/prisma/schema.prisma` (y su migración
  correspondiente) con el equipo de backend.

- **Calidad de las sugerencias de código:** al proponer cambios o escribir código, prioriza
  buenas prácticas (clean code), escalabilidad, mantenibilidad y patrones de diseño probados;
  explica brevemente la razón de la elección y ofrece alternativas cuando existan.

## Ejecución de migraciones en foundify-back (Prisma/Postgres)

- **Responsabilidad de ejecución:** el agente generará las migraciones Prisma, los cambios de
  `schema.prisma`, consultas `EXPLAIN`/`ANALYZE` y los pasos ordenados para aplicar cambios
  (staging → producción). Tú ejecutarás estas instrucciones contra la base de datos real.
- **Formato de entrega:** siempre se proporcionará:
  - El diff de `schema.prisma` y el SQL generado por `prisma migrate dev`/`diff` listo para
    revisar.
  - La secuencia de pasos (`npx prisma migrate deploy`, variables de entorno necesarias,
    comprobaciones post-ejecución).
  - Consultas de verificación (`EXPLAIN ANALYZE`, select de control, etc.).
- **No ejecutar sin validar:** ejecutar primero en `staging`, comprobar latencias y resultados,
  y solo luego aplicar en producción durante la ventana que decidas.

### Regla obligatoria para agentes

- **Siempre** que se propongan cambios de esquema en `foundify-back`, el agente debe:
  1. Entregar la migración Prisma completa (`prisma/migrations/.../migration.sql`) lista para
     revisar y aplicar.
  2. Incluir instrucciones paso a paso con la Prisma CLI (`npx prisma migrate dev`, `deploy`,
     `db seed`) indicando exactamente qué comando correr en cada entorno.
  3. Proveer queries de verificación (`EXPLAIN ANALYZE`, checks de integridad) cuando aplique.
  4. Proveer un plan de rollback (migración inversa o backup) y describir riesgos de datos
     asociados.
  5. Nunca ejecutar nada contra una base de datos remota por sí mismo ni solicitar
     claves/credenciales — esperar confirmación antes de aplicar en staging/producción.

- El agente debe ser conciso: mostrar solo el SQL/migración y los pasos necesarios, y ofrecer
  ayuda para interpretar los resultados que pegues aquí (por ejemplo salida de `EXPLAIN ANALYZE`).

## Uso de Serena (MCP) — Directrices centradas en reducción de tokens

Priorizar siempre la menor huella de tokens compatible con resultados correctos. Serena aporta contexto y potencia en operaciones multi‑archivo, pero tiene un coste fijo de activación; por eso esta sección define reglas y una heurística automática.

1) Regla rápida (one‑liner)
- Si la tarea se resuelve con 1–2 llamadas nativas (`grep_search`, `read_file`, `file_search`) → usa herramientas nativas.
- Si la tarea requiere ≥3 operaciones dependientes o afecta ≥5 archivos → considerar activar Serena en modo batch.

2) Heurística automática (prefiltro y estimador)
- Paso A — Prefiltro nativo: ejecutar `grep_search`/`file_search` para contar archivos/occurrencias relevantes. Esto es ligero y barato.
- Paso B — Estimación de coste: comparar
  - `coste_serena ≈ coste_fijo_serena + ops * coste_por_op_serena`
  - `coste_nativo ≈ llamadas_nativas * coste_por_llamada_nativa`
- Activar Serena sólo si `coste_serena < coste_nativo` **y** la tarea supera el umbral mínimo (configurable: ops ≥3 o archivos ≥5).

3) Modo batch y salidas compactas
- Cuando Serena se active, usar **una sola activación** y ejecutar todas las búsquedas/edits dentro de esa sesión (modo `batch-only`).
- Pedir salidas compactas: `return: paths[]`, `return: patches[]`, `return: summary{counts}`; evitar explicaciones narrativas salvo petición explícita.

4) Fallback y límites
- Si la estimación muestra mayor coste con Serena, o si la sesión produce listados muy grandes, entrar en fallback automático a flujo nativo (`grep_search` → `read_file` → `apply_patch`).
- Limitar respuestas largas: truncar listados a las primeras N rutas (configurable) y pedir confirmación para expandir.

5) Cache y sesión
- Cachear resultados de `grep_search`/`read_file` durante la sesión para evitar repetir llamadas.

6) Transparencia y control del usuario
- Mostrar antes de activar Serena: nº de archivos afectados y estimación aproximada de tokens. Si la estimación > X (configurable), pedir confirmación.
- Permitir flags de override: `--force-serena` y `--force-native`.

7) Medición y ajuste
- Registrar (opcional, local) estimación vs consumo real por sesión para refinar heurísticas.

8) Casos de uso recomendados (resumen)
- Usa herramientas nativas para: búsquedas puntuales, lecturas únicas, tareas en ≤2 archivos.
- Usa Serena para: refactors multi‑archivo, renombres semánticos globales, búsquedas/edits en >5 archivos, workflows con 3+ pasos dependientes.

Implementación práctica: los agentes deben seguir el flujo `prefiltro nativo -> estimador -> decidir activar Serena (batch) o usar nativas -> ejecutar -> log/ajuste`.

Notas: los valores de `coste_fijo_serena`, `coste_por_op_serena`, `coste_por_llamada_nativa`, N (truncado) y X (advertencia) son configurables y deben ajustarse según telemetría local.
