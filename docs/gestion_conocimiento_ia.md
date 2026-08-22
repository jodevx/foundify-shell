# Gestión del Conocimiento — Foundify

**Stack**: Angular 20 (standalone, zoneless + Signals) → Supabase (Auth, PostgREST, Storage)  
**Repositorio activo**: `foundify-shell`  
**Herramientas IA**: GitHub Copilot + Serena (MCP)

---

## Resumen de archivos de gestión del conocimiento

Breve referencia de los archivos relacionados con la gestión del conocimiento y su rol:

- `.github/copilot-instructions.md`: guía automática que Copilot Chat carga como contexto inicial; contiene resumen del proyecto, reglas y orden de lectura para agentes.
- `docs/business-rules.md`: reglas funcionales críticas (estados, transiciones, permisos). Debe actualizarse en el mismo PR que cualquier cambio de negocio.
`docs/architecture-frontend.md`: documentación de arquitectura frontend y estructura de carpetas.
- `docs/gestion_conocimiento_ia.md`: política y plan de gestión del conocimiento (documento principal de este propósito).
- `.serena/project.yml`: configuración de Serena (indexado, language servers, opciones de activación); controla cómo los agentes Serena ven el proyecto.
- `.serena/.gitignore`: controla qué memorias/artefactos de Serena se comparten en el repo.
- `.github/workflows/docs-sync-check.yml`: workflow que falla el PR si se modifica código de negocio/arquitectura sin actualizar los docs correspondientes.

---

## Objetivo

Que cualquier desarrollador o agente de IA entienda el 80% del sistema **antes de leer código**.  
Reducir tokens consumidos. Reducir tiempo de onboarding. Evitar pérdida de conocimiento tácito.

---

## Principios

1. Documentar **decisiones, reglas de negocio y arquitectura** — no código evidente.
2. Toda documentación vive dentro del repositorio.
3. Documentar en español (es el idioma del negocio y del equipo).
4. Actualizar los docs como parte del cambio — no después.

---

## Estructura objetivo (simplificada)

```
foundify-shell/
├── .github/
│   └── copilot-instructions.md  ← único punto de entrada, auto-cargado por Copilot Chat
└── docs/
  ├── architecture-frontend.md ← ✅ ya existe, mantener
  └── business-rules.md        ← el único doc nuevo realmente crítico
```

Se eliminan del plan original: `.ai/context.md`, `.vscode/settings.json` (inyección de contexto),
`docs/project-context.md`, `docs/technical-decisions.md` y `docs/modules/*.md`. Motivo abajo.

---

## Por qué se simplifica

- **`.github/copilot-instructions.md` ya se carga automáticamente** en cada request de Copilot
  Chat en VS Code, sin ninguna configuración adicional. No hace falta un `.ai/context.md` aparte
  ni una entrada en `.vscode/settings.json` (`codeGeneration.instructions` es un mecanismo
  antiguo pensado para completions, no para chat) — son dos archivos con el mismo contenido y
  un paso de config que no aporta nada.
- **`project-context.md`** son 3-4 líneas (qué es, usuarios, alcance) que caben en el header de
  `copilot-instructions.md`. No justifica un archivo propio.
- **`technical-decisions.md` (ADRs)** se crea vacío y termina llenándose de decisiones triviales
  solo para justificar su existencia. Se pospone: se crea el primer ADR el día que exista una
  decisión no evidente que valga la pena registrar, no antes.
- **`docs/modules/*.md`** es prematuro con 4 módulos pequeños; esa información cabe en secciones
  de `architecture-frontend.md`. Se separa un módulo a su propio archivo solo cuando su sección
  crezca más de una pantalla.
- **No confundir dos sistemas de "memoria" distintos**:
  - `.serena/memories/*.md` — se commitea al repo (no está en `.gitignore`), lo comparte todo el
    equipo y lo leen agentes compatibles con Serena. Se genera con el `onboarding` de Serena en
    vez de escribirse a mano, para no duplicar lo que ya vive en `docs/`.
  - Memoria nativa de Copilot Chat (`/memories/`) — vive en el almacenamiento local de VS Code,
    **no se commitea, no la ve el resto del equipo ni otros agentes**. Sirve solo como notas
    personales de trabajo (atajos, comandos, gotchas verificados), nunca como sustituto de
    `docs/` o de `copilot-instructions.md`.

---

## Documentos

### `docs/business-rules.md` — reglas funcionales

El documento más crítico. Contiene lo que **no se puede inferir del código**.

```markdown
## Registro y acceso
## Publicación de objetos
## Estados y transiciones
## Reclamaciones
## Permisos y roles
```

---

## Configuración Copilot

### `.github/copilot-instructions.md`

Único archivo de configuración necesario. Se carga automáticamente, sin tocar `.vscode/settings.json`.

```markdown
# Foundify — Contexto para Copilot

## Qué es
Aplicación para reportar y reclamar objetos perdidos.

## Stack
Angular 20 (standalone, zoneless + Signals) → Supabase (Auth, PostgREST, Storage)

## Módulos
- auth: login, registro, sesión con Supabase Auth
- items: publicar y buscar objetos perdidos/encontrados
- claims: reclamaciones entre usuarios
- categories: categorías de objetos (solo lectura)

Antes de cualquier tarea no trivial:
1. Leer `docs/architecture-frontend.md`.
2. Leer `docs/business-rules.md` si la tarea toca reglas de negocio.

Reglas:
- Respetar la arquitectura existente.
- No introducir patrones nuevos sin justificación.
- El dominio de negocio se expresa en español.
- Actualizar la documentación cuando cambie una funcionalidad.
```

---

## Integración con Serena

Serena indexa los archivos del proyecto para que los agentes puedan consultarlos eficientemente. Para que funcione bien:

- Un tema por archivo — no mezclar responsabilidades.
- Encabezado `#` claro y descriptivo en cada documento.
- Dejar que Serena genere sus propias memorias (`onboarding`) en vez de escribirlas a mano;
  `docs/` y `copilot-instructions.md` son la fuente de verdad, Serena solo la indexa.

---

## Orden de lectura para agentes

1. `.github/copilot-instructions.md` (automático)
2. `docs/architecture-frontend.md`
3. `docs/business-rules.md`
4. Código fuente

---

## Política de cambios Frontend ↔ Backend

Cuando un ajuste en el frontend pueda requerir también un cambio en el backend (esquema, RLS, RPCs, etc.), el agente o la persona que propone el cambio debe **identificar** si la modificación afecta seguridad, reglas de negocio o estructura de datos, y **sugerir** explícitamente la necesidad de un ajuste en backend.

### Si decides que se haga el ajuste en Supabase — pasos recomendados

1. **Identifica y documenta el cambio**: describe claramente qué columna/tabla/función/política se va a crear o modificar y por qué (ej.: "añadir filter.onlyMine → requiere index y policy para optimizar consultas por user_id").

2. **Editar el repositorio backend**: abre el repo `foundify-back` (si existe) y edita `supabase/schema.sql` añadiendo/modificando SQL DDL/DML necesario (ej.: `ALTER TABLE items ADD COLUMN ...;`, `CREATE POLICY ...;`). Si el backend está dentro del mismo repo, editar el archivo correspondiente.

3. **Crear migración o usar CLI** (opcional pero recomendado):
  - Con Supabase CLI: desde el repo backend ejecutar `supabase db diff` / `supabase db push` según flujo del proyecto.
  - Si no usas CLI, mantener el SQL en `schema.sql` y añadir un archivo de migración numerado en la carpeta de migrations del backend.

4. **Actualizar RLS y pruebas locales**: para cambios en políticas, probar localmente o en staging:
  - Ejecuta el SQL en una base de datos de staging (Supabase Project staging) usando el SQL editor o `psql`.
  - Verifica con consultas y con tokens de usuario (simular sesiones) que las reglas aplican correctamente.

5. **Actualizar documentación**:
  - Modifica `docs/business-rules.md` si la regla de negocio cambia.
  - Añade en la documentación interna las instrucciones para validar el cambio (ej.: endpoints a consultar, tokens a usar).

6. **Revisión**: pedir revisión de un colega con conocimiento en DB/RLS para cambios críticos.

7. **Despliegue**:
  - Si usas migrations: ejecutar migración en staging, validar, luego en producción.
  - Si aplicas SQL directo desde el dashboard: aplicar en staging y luego en producción durante ventana aprobada.

8. **Verificación post-despliegue**:
  - Ejecutar los select/test de humo en producción.
  - Verificar logs y errores asociados.

9. **Cerrar el ciclo**:
  - Actualizar `docs/business-rules.md` y `docs/gestion_conocimiento_ia.md` con cualquier nota operativa relevante.
  - Registrar la persona responsable del cambio y el timestamp en la documentación de seguimiento.

Si quieres, puedo generar la checklist y los snippets SQL concretos para el cambio que ya detectamos (`onlyMine` / `user_id` index / policy), y proponerte el SQL y la política RLS que habría que aplicar en `foundify-back/supabase/schema.sql`.

---

## Plan de implementación

### Fase 1 — Base (ahora)

1. Crear `.github/copilot-instructions.md` con el resumen del proyecto y las reglas.
2. Crear `docs/business-rules.md` con las reglas actuales.
3. (Opcional) Crear otras notas de estado si es necesario (no obligatorio).

---
 

### Fase 2 — Cuando surja la necesidad

4. Crear `docs/technical-decisions.md` el día que exista un primer ADR real que registrar.
5. Separar un módulo a `docs/modules/<modulo>.md` solo si su sección en
   `architecture-frontend.md` crece demasiado.

### Fase 3 — Mantenimiento continuo

6. Aplicar el checklist en cada PR.
7. Revisar `copilot-instructions.md` al inicio de cada sprint o funcionalidad nueva.

