-- Elimina los campos "Detalles adicionales" (color, marca, material) de items,
-- ya removidos del formulario/detalle en el frontend.

begin;

alter table public.items
  drop column if exists color,
  drop column if exists brand,
  drop column if exists material;

commit;
