-- =====================================================================
--  Suplementos MQG · permisos de lectura/escritura de las tablas
--  Ejecuta este archivo DESPUÉS de 01 y 02 (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  Los proyectos nuevos de Supabase ya no dan acceso automático a las
--  tablas. Aquí se da solo lo necesario; las reglas (RLS) de 01 y 02
--  siguen decidiendo QUÉ filas puede ver o cambiar cada quien.
-- =====================================================================

grant usage on schema public to anon, authenticated;

-- Visitantes de la tienda: solo leen el catálogo y el stock.
grant select on public.catalog, public.stock to anon;

-- Usuarios con sesión (dueño y vendedores). RLS limita cada fila:
-- el dueño ve todo; el vendedor, solo pedidos y stock de su sede.
grant select, insert, update, delete on
  public.catalog, public.stock, public.orders, public.rewards,
  public.raffle, public.winners, public.admins
to authenticated;
