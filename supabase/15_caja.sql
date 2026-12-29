-- =====================================================================
--  Suplementos MQG · Caja del día
--  Ejecuta este archivo DESPUÉS de 14_ventas_premios.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  Qué hace: cuando un pedido de la web pasa a "pagado", guarda el día, la hora
--  y quién lo marcó. Así la Caja lo cuenta el día en que entró la plata,
--  no el día en que el cliente hizo el pedido.
--  No toca: productos, precios, promos, clientes, premios, stock ni los pedidos que ya tienes.
--  Si vuelves a ejecutar cualquiera de los archivos anteriores, este sigue funcionando.
-- =====================================================================

create or replace function public.mqg_paid_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text := coalesce(old.data->>'status', ''); b text := coalesce(new.data->>'status', '');
begin
  if b = 'entregado' and a <> 'entregado' then
    new.data := new.data || jsonb_build_object('paidAt', now(), 'paidBy', coalesce((select email from auth.users where id = auth.uid()), ''));
  elsif a = 'entregado' and b not in ('entregado', 'cancelado') then
    new.data := new.data - 'paidAt' - 'paidBy';   -- se marcó pagado por error
  end if;
  return new;
end $$;
revoke all on function public.mqg_paid_stamp() from public, anon, authenticated;

create or replace trigger orders_paid before update on public.orders for each row execute function public.mqg_paid_stamp();

update public.catalog set data = jsonb_set(data, '{settings,v15}', 'true'::jsonb), updated_at = now() where id = 1;

select 'listo: caja del día ACTIVADA' as estado,
       (select count(*) from public.orders where status = 'entregado') as ventas_pagadas,
       (select count(*) from public.orders where status in ('pendiente', 'confirmado', 'listo')) as pedidos_por_cobrar;
