-- Corrige hallazgos de los advisors de Supabase (seguridad + performance) detectados
-- en una revisión de arquitectura temprana:
--   1) auth_rls_initplan: políticas RLS que reevaluaban auth.uid() por fila.
--   2) Política duplicada items_update / items_update_owner (misma condición).
--   3) function_search_path_mutable: fn_sync_pending_claims sin search_path fijo.
--   4) get_items_for_user: función RPC no usada por el frontend (dead code), se elimina.
--   5) anon_security_definer_function_executable: handle_new_user y get_inbox_for_user
--      ejecutables por roles que no deberían poder invocarlos directo vía PostgREST.
--
-- No cambia ninguna regla de negocio ni de acceso: mismas condiciones, solo reescritas
-- como (select auth.uid()) para que el planner las evalúe una sola vez por consulta
-- en vez de una vez por fila (recomendación oficial de Supabase para RLS a escala).

begin;

-- 1) profiles -------------------------------------------------------------
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update
  using ((select auth.uid()) = id);

-- 2) items ------------------------------------------------------------------
drop policy if exists items_insert on public.items;
create policy items_insert on public.items
  for insert
  with check ((select auth.uid()) = user_id);

-- items_update e items_update_owner eran idénticas; se deja solo la segunda.
drop policy if exists items_update on public.items;
drop policy if exists items_update_owner on public.items;
create policy items_update_owner on public.items
  for update
  using ((select auth.uid()) = user_id);

drop policy if exists items_delete_owner on public.items;
create policy items_delete_owner on public.items
  for delete
  using ((select auth.uid()) = user_id);

-- 3) claims -------------------------------------------------------------
drop policy if exists claims_select on public.claims;
create policy claims_select on public.claims
  for select
  using (
    (select auth.uid()) = claimant_id
    or exists (
      select 1 from public.items
      where items.id = claims.item_id
        and items.user_id = (select auth.uid())
    )
  );

drop policy if exists claims_insert on public.claims;
create policy claims_insert on public.claims
  for insert
  with check ((select auth.uid()) = claimant_id);

drop policy if exists claims_update_owner on public.claims;
create policy claims_update_owner on public.claims
  for update
  using (
    exists (
      select 1 from public.items
      where items.id = claims.item_id
        and items.user_id = (select auth.uid())
    )
  );

drop policy if exists claims_update_claimant on public.claims;
create policy claims_update_claimant on public.claims
  for update
  using ((select auth.uid()) = claimant_id);

-- 4) search_path fijo en funciones propias ---------------------------------
alter function public.fn_sync_pending_claims() set search_path = public;

-- get_items_for_user no está referenciada desde foundify-shell (ItemsService.getAll
-- usa consulta directa a PostgREST) — se elimina en vez de parchearla.
drop function if exists public.get_items_for_user(uuid, integer, integer);

-- 5) Funciones SECURITY DEFINER expuestas de más por PostgREST --------------
-- handle_new_user solo debe dispararse como trigger de auth.users; no es una RPC pública.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- get_inbox_for_user es una RPC legítima pero solo para usuarios autenticados.
revoke execute on function public.get_inbox_for_user() from anon;

commit;
