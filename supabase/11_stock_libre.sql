-- =====================================================================
--  Suplementos MQG · stock libre (vender sin control de stock)
--  Ejecuta este archivo DESPUÉS de 10_direcciones.sql (SQL Editor → Run).
--
--  Qué hace:
--   1. Deja la tienda en "stock libre": todos los productos salen
--      disponibles y los pedidos NO revisan ni descuentan el stock.
--   2. Cuando tengas el stock real (enero), lo cargas en Panel → Productos
--      y cambias Panel → Configuración → Control de stock a "Con control".
--      Desde ahí la tienda vuelve a descontar y a marcar "Agotado".
--  Si vuelves a ejecutar este archivo, la tienda regresa a stock libre.
--  No toca: productos, precios, promos, combos, sedes, stock guardado ni pedidos.
-- =====================================================================

create or replace function public.place_order(p_cart jsonb, p_info jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text; v_name text; v_sede text; v_mode text; v_pay text; v_dni text; d_card text; d_old text;
  cat jsonb; c jsonb; l jsonb; q jsonb; o jsonb; v_id text; pid text; v_qty int; pname text; recent int; pf jsonb; v_free boolean;
begin
  v_phone := public.mqg_phone(p_info->>'phone');
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Escribe un celular válido de 9 dígitos.'; end if;
  v_name := btrim(coalesce(p_info->>'name', ''));
  if length(v_name) < 2 or length(v_name) > 60 then raise exception 'Escribe tu nombre.'; end if;
  v_dni := public.mqg_dni_norm(p_info->>'dni');
  if coalesce(btrim(p_info->>'dni'), '') <> '' and v_dni is null then raise exception 'El DNI debe tener 8 números.'; end if;
  select data into cat from public.catalog where id = 1;
  if cat is null then raise exception 'La tienda aún no está configurada'; end if;
  v_free := coalesce((cat->'settings'->>'noStock')::boolean, false);
  v_sede := coalesce(p_info->>'sede', '');
  if cat->'sedes'->v_sede is null then raise exception 'Sede no válida'; end if;
  v_mode := coalesce(p_info->>'mode', 'delivery');
  if v_mode not in ('delivery', 'recojo') then raise exception 'Modo de entrega no válido'; end if;
  v_pay := left(coalesce(p_info->>'payment', ''), 40);
  if jsonb_typeof(p_cart) is distinct from 'array' or jsonb_array_length(p_cart) < 1 or jsonb_array_length(p_cart) > 30 then
    raise exception 'El carrito está vacío o no es válido';
  end if;
  for c in select * from jsonb_array_elements(p_cart) loop
    if coalesce(c->>'kind', '') not in ('product', 'pack', 'combo') or coalesce(c->>'qty', '') !~ '^[0-9]{1,2}$'
       or (c->>'qty')::int < 1 or (c->>'qty')::int > 10 or length(coalesce(c->>'burner', '')) > 30 or length(coalesce(c->>'gift', '')) > 60 then
      raise exception 'El carrito no es válido (máximo 10 unidades por producto)';
    end if;
  end loop;

  -- un pedido a la vez por celular, y freno a pedidos repetidos
  perform pg_advisory_xact_lock(hashtext('mqg:' || v_phone));
  select count(*) into recent from public.orders where phone = v_phone and status = 'pendiente' and created_at > now() - interval '1 day';
  if recent >= 5 then raise exception 'Ya tienes varios pedidos pendientes. Escríbenos por WhatsApp para confirmarlos.'; end if;

  d_old := public.mqg_dni(v_phone);
  d_card := coalesce(v_dni, d_old);
  q := public.mqg_quote(p_cart, v_sede, v_mode, v_phone, d_card);

  loop
    v_id := 'MQG-' || public.mqg_code(5);
    exit when not exists (select 1 from public.orders where id = v_id);
  end loop;

  -- descontar stock de la sede (si no alcanza, se cancela todo el pedido).
  -- Con "stock libre" (Configuración → Control de stock) no se mira ni se descuenta.
  if not v_free then
  for l in select * from jsonb_array_elements(q->'lines') loop
    for pid in select jsonb_array_elements_text(l->'items') loop
      v_qty := (l->>'qty')::int;
      update public.stock set qty = qty - v_qty where product_id = pid and sede = v_sede and qty >= v_qty;
      if not found then
        select x->>'name' into pname from jsonb_array_elements(cat->'products') x where x->>'id' = pid;
        raise exception 'Sin stock suficiente de % en %', coalesce(pname, pid), cat->'sedes'->v_sede->>'name';
      end if;
    end loop;
  end loop;
  end if;

  if q->>'reward' is not null then
    update public.rewards
       set data = data || jsonb_build_object('status', 'canjeado', 'redeemedOrder', v_id, 'redeemedAt', now())
     where id = q->>'reward' and status = 'pendiente';
  end if;

  o := jsonb_build_object(
    'id', v_id, 'date', now(), 'source', 'web',
    'customer', jsonb_strip_nulls(jsonb_build_object('name', v_name, 'phone', v_phone, 'dni', d_card)),
    'sede', v_sede, 'mode', v_mode,
    'address', left(coalesce(p_info->>'address', ''), 200),
    'payment', v_pay, 'notes', left(coalesce(p_info->>'notes', ''), 300),
    'items', q->'lines',
    'gifts', coalesce((select jsonb_agg(g->>'label') from jsonb_array_elements(q->'gifts') g), '[]'),
    'discounts', q->'discounts',
    'regular', q->'regular', 'subtotal', q->'subtotal', 'disc', q->'disc', 'deliveryFee', q->'deliveryFee',
    'total', q->'total', 'savings', q->'savings',
    'status', 'pendiente', 'spinUsed', false, 'rewardUsed', q->'reward', 'purchaseNumber', q->'purchaseNumber',
    'stamp', q->'stamp', 'loyaltyPos', q->'loyaltyPos');
  if v_free then o := o || jsonb_build_object('stockFree', true); end if;
  if v_dni is not null and d_old is not null and v_dni <> d_old then
    o := o || jsonb_build_object('dniWarn', 'DNI distinto al de su ficha (' || d_old || ')');
  elsif v_dni is not null and exists (select 1 from public.customers where data->>'dni' = v_dni and phone <> v_phone) then
    o := o || jsonb_build_object('dniWarn', 'Ese DNI ya se usó con otro celular');
  end if;
  insert into public.orders (id, data) values (v_id, o);

  -- ficha opcional: solo con permiso del cliente, y sin pisar lo que ya estaba guardado
  if p_info->'profile'->>'consent' = 'true' then
    pf := jsonb_strip_nulls(jsonb_build_object('birthday', public.mqg_birthday(p_info->'profile'->>'birthday'),
            'goal', public.mqg_goal(p_info->'profile'->>'goal')));
    insert into public.customers (phone, data) values (v_phone, pf || jsonb_build_object('consent', true, 'consentAt', now(), 'consentBy', 'web'))
      on conflict (phone) do update set updated_at = now(),
        data = pf || coalesce((select jsonb_object_agg(key, value) from jsonb_each(public.customers.data) where value <> '""'::jsonb), '{}'::jsonb)
               || case when coalesce((public.customers.data->>'consent')::boolean, false) then '{}'::jsonb
                       else jsonb_build_object('consent', true, 'consentAt', now(), 'consentBy', 'web') end;
  end if;
  perform public.mqg_link_dni(v_phone, v_dni);
  return o;
end $$;

create or replace function public.admin_set_status(p_id text, p_status text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare o record; it jsonb; pid text; ids jsonb; cat jsonb; used_in text; v_notice text := null;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if p_status not in ('pendiente', 'confirmado', 'listo', 'entregado', 'cancelado') then raise exception 'Estado no válido'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if not public.staff_sede(o.sede) then raise exception 'Este pedido es de otra sede'; end if;
  perform pg_advisory_xact_lock(hashtext('mqg:' || o.phone));
  if o.status = 'cancelado' and p_status <> 'cancelado' then
    raise exception 'Un pedido cancelado no se puede reactivar: registra uno nuevo.';
  end if;
  if p_status = 'cancelado' and o.status <> 'cancelado' then
    select data into cat from public.catalog where id = 1;
    for it in select * from jsonb_array_elements(o.data->'items') loop
      -- un pedido hecho con stock libre no descontó nada: no hay nada que devolver
      if it->>'kind' = 'manual' or coalesce((o.data->>'stockFree')::boolean, false) then continue; end if;
      ids := coalesce(it->'items',
        case when it->>'kind' = 'pack'
          then (select x->'items' from jsonb_array_elements(cat->'packs') x where x->>'id' = it->>'id' limit 1)
          else jsonb_build_array(it->>'id') end, '[]'::jsonb);
      for pid in select jsonb_array_elements_text(ids) loop
        insert into public.stock (product_id, sede, qty) values (pid, o.sede, (it->>'qty')::int)
          on conflict (product_id, sede) do update set qty = public.stock.qty + excluded.qty;
      end loop;
    end loop;
    if coalesce(o.data->>'rewardUsed', '') <> '' then
      -- el premio que usó vuelve al cliente, salvo que el pedido que lo ganó también esté cancelado
      update public.rewards r set data = (r.data - 'redeemedOrder' - 'redeemedAt') || jsonb_build_object('status',
          case when exists (select 1 from public.orders x where x.id = r.data->>'orderId' and x.status = 'cancelado') then 'anulado' else 'pendiente' end)
       where r.id = o.data->>'rewardUsed';
    end if;
    -- el premio que ganó con este pedido se anula, si todavía no lo usó
    update public.rewards set data = data || jsonb_build_object('status', 'anulado', 'voidedAt', now())
     where data->>'orderId' = p_id and status = 'pendiente';
    select data->>'redeemedOrder' into used_in from public.rewards where data->>'orderId' = p_id and status = 'canjeado' limit 1;
    if found then v_notice := 'Ojo: el premio de ruleta de este pedido ya se usó (' || coalesce(used_in, 'tienda') || ').'; end if;
  end if;
  update public.orders set data = data || jsonb_build_object('status', p_status, 'updatedBy', (select email from auth.users where id = auth.uid()))
   where id = p_id;
  return (select data from public.orders where id = p_id) || case when v_notice is null then '{}'::jsonb else jsonb_build_object('notice', v_notice) end;
end $$;

update public.catalog
   set data = jsonb_set(jsonb_set(data, '{settings,noStock}', 'true'), '{settings,v11}', 'true'),
       updated_at = now()
 where id = 1;

select case when (data->'settings'->>'noStock')::boolean then 'stock libre: ACTIVADO' else 'con control de stock' end as estado
  from public.catalog where id = 1;
