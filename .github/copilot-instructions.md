# Foundify Shell — Contexto para Copilot

## Qué es
Aplicación web para reportar y reclamar objetos perdidos/encontrados.

## Stack
- Angular 20 (standalone components, **zoneless**, Signals) como shell/host.
- Supabase (Auth + PostgREST + Storage) como backend de datos; ver `docs/architecture-frontend.md` para la arquitectura e integración con el backend.

## Módulos (`src/app/features/`)
- `auth`: login, registro, sesión (Supabase Auth).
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
- La seguridad de acceso real vive en RLS de Postgres (`foundify-back/supabase/schema.sql`), no
  solo en el frontend — cualquier cambio de permisos debe reflejarse en ambos repos.
- Respetar la arquitectura existente (standalone + signals + zoneless); no introducir
  NgModules, Zone.js ni patrones nuevos sin justificarlo.
- Actualizar `docs/business-rules.md` o `docs/architecture-frontend.md` como parte del mismo PR
  cuando el cambio afecte esas reglas — no como tarea aparte. El workflow de CI
  `docs-sync-check.yml` **bloquea el PR** si detecta cambios en código de negocio/arquitectura
  sin el doc correspondiente actualizado — no es solo una sugerencia, falla el check.

-- **Cambio Frontend ↔ Backend:** si un cambio de frontend puede afectar datos, permisos o RLS,
  consulta `docs/gestion_conocimiento_ia.md` y coordina el ajuste necesario en
  `foundify-back/supabase/schema.sql` con el equipo de backend. El documento contiene el
  procedimiento paso a paso para realizar y validar cambios en Supabase.

- **Calidad de las sugerencias de código:** al proponer cambios o escribir código, prioriza
  buenas prácticas (clean code), escalabilidad, mantenibilidad y patrones de diseño probados;
  explica brevemente la razón de la elección y ofrece alternativas cuando existan.

## Ejecución de scripts en Supabase

- **Responsabilidad de ejecución:** el agente generará los scripts SQL, consultas `EXPLAIN`/`ANALYZE`,
  y los pasos ordenados para aplicar cambios en Supabase (staging → producción). Tú ejecutarás
  estas instrucciones en el proyecto Supabase (Dashboard o CLI).
- **Formato de entrega:** siempre proporcionaré:
  - El SQL completo listo para pegar/ejecutar.
  - La secuencia de pasos (entorno, comandos CLI alternativos, comprobaciones pos-ejecución).
  - Consultas de verificación (`EXPLAIN ANALYZE`, select de control, etc.).
- **No ejecutar sin validar:** ejecutar primero en `staging`, comprobar latencias y resultados,
  y solo luego aplicar en producción durante la ventana que decidas.

### Regla obligatoria para agentes

- **Siempre** que se propongan cambios que impliquen ejecutar SQL en Supabase, el agente debe:
  1. Entregar el SQL completo en un archivo de migración y en bloque listo para ejecutar.
  2. Incluir instrucciones paso a paso para la interfaz web de Supabase (Dashboard → SQL Editor),
     indicando exactamente qué pegar, qué botones pulsar y qué valores reemplazar (ej.: `<USER_UUID>`).
  3. Proveer comandos alternativos con Supabase CLI y ejemplos `curl` para RPCs cuando aplique.
  4. Proveer queries de verificación (`EXPLAIN ANALYZE`, checks de integridad) y un script de
     reconciliación para columnas denormalizadas si procede (ej.: `pending_claims_count`).
  5. Proveer un script de rollback seguro y describir riesgos de datos asociados.
  6. Nunca ejecutar nada por sí mismo ni solicitar claves/credenciales — esperar a que tú
     pegues/ejecutes en el Dashboard o CLI y reportes el resultado.

- El agente debe ser conciso: mostrar solo el SQL y los pasos necesarios, y ofrecer ayuda para
  interpretar los resultados que pegues aquí (por ejemplo salida de `EXPLAIN ANALYZE`).

## Uso de Serena (MCP)

Use Serena strategically based on task complexity—**prioritize lowest token cost with satisfactory results**.

**Core Rule: Token-Efficient Decision Matrix**

- ✅ **Use Serena for:** Multi-step workflows (≥3 ops), code edits, complex refactoring, symbol navigation, bulk operations, directory traversals, project activation

- ❌ **Avoid Serena for:** Single-call pattern searches, simple one-liner grep (<100 lines), quick file checks (use native `grep_search`, `file_search` instead)

- **Evaluation:** Before activating Serena, ask:

  1. *"Can a single native tool call solve this?"* If YES → use native tool

  2. *"Will I need 3+ follow-up operations?"* If YES → activate Serena once, batch all

  3. *"Is the search scope <100 files?"* If YES → native tools (lower overhead)

  4. If UNCERTAIN → start with native tool; escalate to Serena if results are incomplete

**Rules:**

- **Activate project first:** Call `mcp_serena_activate_project` only if the task requires multi-step Serena operations.

- **Pattern search exemption:** Single `grep_search` call for pattern matching is **MORE token-efficient** than `mcp_serena_execute_shell_command` → use `grep_search` directly.

- **Context persistence:** Serena activation = ~500 tokens fixed cost. Break-even point is 3 operations. If planning ≥3 operations → keep active. If 1-2 operations → deactivate after each.

- **Output density:** Avoid shell commands that produce >2KB output. Prefer structured outputs (`grep_search`) over verbose streams (`mcp_serena_execute_shell_command`).

- **Iterate within Serena:** If using Serena and results are incomplete, retry within Serena (e.g., refine glob patterns, add `max_results`, use pagination). **Do NOT fallback to native tools mid-task** (3x token penalty).

- **Token optimization:** Choose the tool that gives satisfactory results with lowest token overhead. Serena excels at context and bulk operations; native tools excel at single-call queries.

- Keep changes minimal and aligned with the existing codebase.

**Serena Tool Mapping (Token-Optimized Decision Tree):**

| Task | Best Choice | Why | Scope Threshold | Fallback |

|------|-------------|-----|-----------------|----------|

| Find files by pattern (simple) | `file_search` | Single call, fast output | <100 files | `mcp_serena_find_file` if complex filters needed |

| Search text/patterns (simple) | `grep_search` | One-liner, direct results, ~1K tokens vs ~3K for Serena | <100 files | `mcp_serena_execute_shell_command` if 50-500 files or complex logic |

| List directory contents | `list_dir` (quick check) or `mcp_serena_list_dir` (in workflow) | `list_dir` is lightweight; Serena if part of larger task | N/A | — |

| Read file content (single) | `read_file` | Direct, low tokens (~500) | Single file | `mcp_serena_read_file` if part of 3+ multi-file task |

| Find symbol references | `vscode_listCodeUsages` (quick) or `mcp_serena_find_symbol` (project-aware) | Quick lookup vs semantic-aware; use Serena if multi-step | <50 usages | `mcp_serena_find_symbol` for codebase-wide |

| Go to symbol definition | `vscode_renameSymbol` (quick) or `mcp_serena_search_symbol` | Lightweight vs project context | N/A | — |

| Rename symbol (codebase-wide) | `mcp_serena_rename_symbol` | Safe, handles scope; only use for 10+ files or complex deps | >10 files | — |

| Project activation | `mcp_serena_activate_project` | Required for Serena ops; only if ≥3 planned operations | N/A | — |

| Code edits (single) | `replace_string_in_file` | ~500 tokens | Single file | `mcp_serena_edit_file` if 3+ files or multi-file refactoring |

| Bulk code edits | `multi_replace_string_in_file` (≤5 files) or `mcp_serena_edit_file` (>5 files) | Efficiency at scale | 5-100 files | — |

⚠️ **When to Switch Tools (Token Optimization):**

- **Simple grep needed?** Use `grep_search` → saves ~2-3K tokens vs Serena setup

- **Quick file check?** Use `file_search` or `read_file` → no project overhead

- **Multi-step refactoring?** Use Serena once → all ops stay in context

- **Unsure?** Start with native tool; if results are incomplete/fail → retry with Serena

- **If already in Serena:** Iterate within Serena (refine patterns, adjust parameters, use pagination) rather than switching to native tools mid-task

- **Switching penalty:** Failed Serena op + fallback to native tool = ~3x token cost of using native tool initially

- **When to deactivate Serena:** After task completion, only keep active if ≥3 follow-up operations planned

**Workflow preference:**

1. **Evaluate first:** Can this task be solved with a single native tool call? If YES → use it. If NO → activate Serena.

2. **If Serena:** Activate project, perform all related operations within Serena, iterate if needed.

3. **Non-Serena only for:** Single-call queries (grep, file search), validation steps, external commands.

**Example Decision Flow:**

- Task: *Find all `ngOnInit` in common/components* → Use `grep_search` (one call, ~1K tokens)

- Task: *Refactor 5 components using ngOnInit* → Activate Serena → find symbols → edit files (multi-step, better with context)

- Task: *Quick read of one file* → Use `read_file` (~500 tokens)

- Task: *Rename a symbol across 20 files* → Activate Serena → `mcp_serena_rename_symbol` (one operation, handles scope)

- Task: *Grep, then if needed edit 3 files* → Start with `grep_search` → if editing needed, activate Serena once for all 3 edits

- Task: *List dir + read 1 file* → Use `list_dir` + `read_file` → no Serena needed

- Task: *Grep + find symbols + refactor 10 files* → Activate Serena → perform all ops within it → deactivate on completion

This instruction applies to future Copilot conversations in this workspace.
