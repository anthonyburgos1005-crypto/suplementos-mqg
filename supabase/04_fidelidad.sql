-- =====================================================================
--  Suplementos MQG · tarjeta de fidelidad, ficha de clientes y ruleta
--  Ejecuta este archivo DESPUÉS de 01, 02 y 03 (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos. Si algún día vuelves a
--  ejecutar 01 o 02, ejecuta este otra vez al final.
--
--  · El sello se gana con el pedido ENTREGADO y desde una compra mínima.
--  · La ruleta se activa cuando el pedido está ENTREGADO.
--  · Al cancelar un pedido se anula el premio que ganó, si no lo usó.
--  · Ficha del cliente: cumpleaños, objetivo, notas y permiso para escribirle.
--  · Cambio de número: pasa sellos y premios a otro celular (solo dueño).
--  · La ruleta puede tener "Sigue participando" (sin premio).
-- =====================================================================

-- ---------- ficha del cliente ----------
create table if not exists public.customers (
  phone text primary key check (phone ~ '^9[0-9]{8}$'),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.customers enable row level security;
drop policy if exists "clientes dueno" on public.customers;
create policy "clientes dueno" on public.customers for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.customers from anon;
grant select, insert, update, delete on public.customers to authenticated;   -- RLS: solo el dueño

-- ---------- ajustes nuevos (solo la primera vez) ----------
update public.catalog set data = jsonb_set(data, '{settings}',
    '{"stampMin": 50, "theme": "auto"}'::jsonb || coalesce(data->'settings', '{}'::jsonb)) where id = 1;
update public.catalog c set data = jsonb_set(
    case when exists (select 1 from jsonb_array_elements(c.data->'prizes') z where z->>'type' = 'none') then c.data
         else jsonb_set(c.data, '{prizes}', coalesce(c.data->'prizes', '[]'::jsonb) || jsonb_build_object(
           'id', 'z-sigue', 'label', 'Sigue participando', 'type', 'none', 'value', 0, 'color', '#2A2A30',
           'weight', greatest(1, (select round(coalesce(sum((z->>'weight')::numeric), 0) * 0.25) from jsonb_array_elements(c.data->'prizes') z)))) end,
    '{settings,wheelNone}', 'true'::jsonb)
 where id = 1 and not coalesce((c.data->'settings'->>'wheelNone')::boolean, false);

-- ---------- utilidades ----------
-- sellos: pedidos entregados que llegaron a la compra mínima (el pedido guarda "stamp")
create or replace function public.mqg_stamps(p_phone text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders
   where phone = p_phone and status = 'entregado' and coalesce((data->>'stamp')::boolean, true);
$$;
-- ¿ya hay un pedido en camino usando el descuento de la tarjeta?
create or replace function public.mqg_loyalty_open(p_phone text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders where phone = p_phone and status not in ('cancelado', 'entregado')
                    and data->>'loyaltyPos' is not null);
$$;
-- cumpleaños 'MM-DD' válido, o null
create or replace function public.mqg_birthday(p text) returns text
language sql immutable set search_path = public as $$
  select case when p ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
               and substr(p, 4)::int <= (array[31,29,31,30,31,30,31,31,30,31,30,31])[substr(p, 1, 2)::int] then p end;
$$;
create or replace function public.mqg_goal(p text) returns text
language sql immutable set search_path = public as $$
  select case when p in ('volumen', 'definicion', 'energia', 'salud') then p end;
$$;

-- ---------- precio del carrito (misma lógica que la página) ----------
create or replace function public.mqg_quote(p_cart jsonb, p_sede text, p_mode text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb; st jsonb; c jsonb; p jsonb; pk jsonb; z jsonb;
  q int; u numeric; reg numeric; pct numeric;
  lines jsonb := '[]'; gifts jsonb := '[]'; discounts jsonb := '[]';
  regular numeric := 0; subtotal numeric := 0; disc numeric := 0;
  n_prev int; pos int; n_st int; min_st numeric; v_stamp boolean; loy_pos int := null; rw record; reward_id text := null;
  free_ship boolean := false; base_fee numeric; fee numeric; total numeric;
begin
  select data into cat from public.catalog where id = 1;
  if cat is null then raise exception 'La tienda aún no está configurada'; end if;
  st := cat->'settings';

  for c in select * from jsonb_array_elements(p_cart) loop
    q := (c->>'qty')::int;
    if c->>'kind' = 'pack' then
      select x into pk from jsonb_array_elements(cat->'packs') x
        where x->>'id' = c->>'id' and coalesce((x->>'active')::boolean, true) limit 1;
      if pk is null then raise exception 'Un pack del carrito ya no está disponible'; end if;
      select coalesce(sum((x->>'price')::numeric), 0) into reg
        from jsonb_array_elements_text(pk->'items') i join jsonb_array_elements(cat->'products') x on x->>'id' = i;
      u := (pk->>'price')::numeric;
      lines := lines || jsonb_build_object('kind', 'pack', 'id', pk->>'id', 'name', pk->>'name', 'detail', '',
        'qty', q, 'unit', u, 'regular', reg, 'items', pk->'items');
      if coalesce(pk->>'gift', '') <> '' then
        gifts := gifts || jsonb_build_object('label', (pk->>'gift') || case when q > 1 then ' ×' || q else '' end, 'from', pk->>'name');
      end if;
    else
      select x into p from jsonb_array_elements(cat->'products') x
        where x->>'id' = c->>'id' and coalesce((x->>'active')::boolean, true) limit 1;
      if p is null then raise exception 'Un producto del carrito ya no está disponible'; end if;
      reg := (p->>'price')::numeric;
      u := case when coalesce((p->>'promo')::numeric, 0) > 0 and (p->>'promo')::numeric < reg then (p->>'promo')::numeric else reg end;
      lines := lines || jsonb_build_object('kind', 'product', 'id', p->>'id', 'name', p->>'name', 'detail', coalesce(p->>'detail', ''),
        'qty', q, 'unit', u, 'regular', reg, 'items', jsonb_build_array(p->>'id'));
      if coalesce(p->>'gift', '') <> '' then
        gifts := gifts || jsonb_build_object('label', (p->>'gift') || case when q > 1 then ' ×' || q else '' end, 'from', p->>'name');
      end if;
    end if;
    regular := regular + reg * q;
    subtotal := subtotal + u * q;
  end loop;

  -- 1ra compra web o tarjeta de fidelidad
  select count(*) into n_prev from public.orders where phone = p_phone and status <> 'cancelado';
  n_st := public.mqg_stamps(p_phone);
  min_st := coalesce((st->>'stampMin')::numeric, 50);
  v_stamp := subtotal >= min_st;          -- ¿esta compra gana sello (y puede usar la tarjeta)?
  pct := 0;
  if n_prev = 0 and coalesce((st->>'firstPct')::numeric, 0) > 0 then
    pct := (st->>'firstPct')::numeric;
    discounts := discounts || jsonb_build_object('label', '1ra compra web −' || pct || '%', 'amount', round(subtotal * pct / 100, 2));
  elsif v_stamp and not public.mqg_loyalty_open(p_phone) then
    pos := (n_st % 10) + 1;
    if pos = 5 then pct := coalesce((st->>'loyalty5')::numeric, 0);
    elsif pos = 10 then pct := coalesce((st->>'loyalty10')::numeric, 0); end if;
    if pct > 0 then
      loy_pos := pos;
      discounts := discounts || jsonb_build_object('label', 'Tarjeta MQG · ' || pos || 'ª compra −' || pct || '%', 'amount', round(subtotal * pct / 100, 2));
    end if;
  end if;

  -- premio de la ruleta pendiente (el más antiguo)
  if subtotal > 0 then
    select id, data into rw from public.rewards where phone = p_phone and status = 'pendiente' order by created_at, id limit 1;
    if found then
      reward_id := rw.id;
      z := rw.data->'prize';
      if z->>'type' = 'pct' then
        discounts := discounts || jsonb_build_object('label', 'Premio ruleta −' || (z->>'value') || '%', 'amount', round(subtotal * (z->>'value')::numeric / 100, 2));
      elsif z->>'type' = 'amt' then
        discounts := discounts || jsonb_build_object('label', 'Premio ruleta −S/ ' || (z->>'value'), 'amount', least((z->>'value')::numeric, subtotal));
      elsif z->>'type' = 'gift' then
        gifts := gifts || jsonb_build_object('label', z->>'value', 'from', 'Premio ruleta');
      elsif z->>'type' = 'ship' then
        free_ship := true;
      end if;
    end if;
  end if;

  if coalesce((st->>'giftThreshold')::numeric, 0) > 0 and subtotal >= (st->>'giftThreshold')::numeric and coalesce(st->>'thresholdGift', '') <> '' then
    gifts := gifts || jsonb_build_object('label', st->>'thresholdGift', 'from', 'Compra mayor a S/ ' || (st->>'giftThreshold'));
  end if;

  select coalesce(sum((d->>'amount')::numeric), 0) into disc from jsonb_array_elements(discounts) d;
  disc := least(subtotal, disc);
  base_fee := case when p_mode = 'recojo' then 0 else coalesce((cat->'sedes'->p_sede->>'deliveryFee')::numeric, 0) end;
  fee := case when free_ship then 0 else base_fee end;
  if free_ship and base_fee > 0 then
    discounts := discounts || jsonb_build_object('label', 'Premio ruleta · delivery gratis', 'amount', 0);
  end if;
  total := round(greatest(0, subtotal - disc) + fee, 2);

  return jsonb_build_object(
    'lines', lines, 'gifts', gifts, 'discounts', discounts,
    'regular', regular, 'subtotal', subtotal, 'disc', round(disc, 2), 'deliveryFee', fee, 'total', total,
    'savings', round((regular - subtotal) + disc + (base_fee - fee), 2),
    'reward', reward_id, 'purchaseNumber', n_prev + 1, 'stamp', v_stamp, 'loyaltyPos', loy_pos);
end $$;

-- ---------- hacer un pedido ----------
create or replace function public.place_order(p_cart jsonb, p_info jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text; v_name text; v_sede text; v_mode text; v_pay text;
  cat jsonb; c jsonb; l jsonb; q jsonb; o jsonb; v_id text; pid text; v_qty int; pname text; recent int; pf jsonb;
begin
  v_phone := public.mqg_phone(p_info->>'phone');
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Escribe un celular válido de 9 dígitos.'; end if;
  v_name := btrim(coalesce(p_info->>'name', ''));
  if length(v_name) < 2 or length(v_name) > 60 then raise exception 'Escribe tu nombre.'; end if;
  select data into cat from public.catalog where id = 1;
  if cat is null then raise exception 'La tienda aún no está configurada'; end if;
  v_sede := coalesce(p_info->>'sede', '');
  if cat->'sedes'->v_sede is null then raise exception 'Sede no válida'; end if;
  v_mode := coalesce(p_info->>'mode', 'delivery');
  if v_mode not in ('delivery', 'recojo') then raise exception 'Modo de entrega no válido'; end if;
  v_pay := left(coalesce(p_info->>'payment', ''), 40);
  if jsonb_typeof(p_cart) is distinct from 'array' or jsonb_array_length(p_cart) < 1 or jsonb_array_length(p_cart) > 30 then
    raise exception 'El carrito está vacío o no es válido';
  end if;
  for c in select * from jsonb_array_elements(p_cart) loop
    if coalesce(c->>'kind', '') not in ('product', 'pack') or coalesce(c->>'qty', '') !~ '^[0-9]{1,2}$'
       or (c->>'qty')::int < 1 or (c->>'qty')::int > 10 then
      raise exception 'El carrito no es válido (máximo 10 unidades por producto)';
    end if;
  end loop;

  -- un pedido a la vez por celular, y freno a pedidos repetidos
  perform pg_advisory_xact_lock(hashtext('mqg:' || v_phone));
  select count(*) into recent from public.orders where phone = v_phone and status = 'pendiente' and created_at > now() - interval '1 day';
  if recent >= 5 then raise exception 'Ya tienes varios pedidos pendientes. Escríbenos por WhatsApp para confirmarlos.'; end if;

  q := public.mqg_quote(p_cart, v_sede, v_mode, v_phone);

  loop
    v_id := 'MQG-' || public.mqg_code(5);
    exit when not exists (select 1 from public.orders where id = v_id);
  end loop;

  -- descontar stock de la sede (si no alcanza, se cancela todo el pedido)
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

  if q->>'reward' is not null then
    update public.rewards
       set data = data || jsonb_build_object('status', 'canjeado', 'redeemedOrder', v_id, 'redeemedAt', now())
     where id = q->>'reward' and status = 'pendiente';
  end if;

  o := jsonb_build_object(
    'id', v_id, 'date', now(), 'source', 'web',
    'customer', jsonb_build_object('name', v_name, 'phone', v_phone),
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
  return o;
end $$;

-- ---------- ruleta ----------
create or replace function public.spin(p_order text, p_phone text, p_dry boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.mqg_phone(p_phone); o record; cat jsonb; z jsonb; r numeric; rw jsonb; v_id text;
begin
  select * into o from public.orders where upper(id) = upper(btrim(coalesce(p_order, ''))) for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'No encontramos ese código de pedido.'); end if;
  if o.phone <> v_phone then return jsonb_build_object('ok', false, 'msg', 'El celular no coincide con el pedido.'); end if;
  if o.status = 'cancelado' then return jsonb_build_object('ok', false, 'msg', 'Ese pedido fue cancelado.'); end if;
  if o.status <> 'entregado' then
    return jsonb_build_object('ok', false, 'wait', true, 'msg', 'Tu giro se activa cuando recibas tu pedido. Guarda tu código ' || o.id || ' y vuelve ese día.');
  end if;
  if o.spin_used then return jsonb_build_object('ok', false, 'msg', 'Este pedido ya usó su giro. ¡Te esperamos en tu próxima compra!'); end if;
  if p_dry then
    return jsonb_build_object('ok', true, 'order', jsonb_build_object('id', o.id, 'customer', o.data->'customer'));
  end if;

  select data into cat from public.catalog where id = 1;
  r := random();
  with p as (
    select x, sum((x->>'weight')::numeric) over (order by ord) as cum, sum((x->>'weight')::numeric) over () as tot
      from jsonb_array_elements(cat->'prizes') with ordinality t(x, ord)
     where coalesce((x->>'weight')::numeric, 0) > 0)
  select x into z from p where cum >= r * tot order by cum limit 1;
  if z is null then return jsonb_build_object('ok', false, 'msg', 'La ruleta no tiene premios configurados.'); end if;

  -- "Sigue participando": usa el giro, pero no crea premio
  if z->>'type' = 'none' then
    update public.orders set data = data || '{"spinUsed": true, "spinResult": "none"}'::jsonb where id = o.id;
    return jsonb_build_object('ok', true, 'prize', z, 'reward', null);
  end if;

  loop
    v_id := 'R' || public.mqg_code(8);
    exit when not exists (select 1 from public.rewards where id = v_id);
  end loop;
  rw := jsonb_build_object('id', v_id, 'code', 'PREMIO-' || public.mqg_code(4),
    'phone', o.phone, 'name', o.data->'customer'->>'name', 'orderId', o.id,
    'prize', jsonb_build_object('id', z->>'id', 'label', z->>'label', 'type', z->>'type', 'value', z->'value'),
    'status', 'pendiente', 'createdAt', now());
  insert into public.rewards (id, data) values (v_id, rw);
  update public.orders set data = data || '{"spinUsed": true}'::jsonb where id = o.id;
  return jsonb_build_object('ok', true, 'prize', z, 'reward', rw);
end $$;

-- ---------- estado de pedidos ----------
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
      if it->>'kind' = 'manual' then continue; end if;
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

-- ---------- venta en tienda ----------
create or replace function public.store_sale(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p->>'phone'); v_name text := btrim(coalesce(p->>'name', ''));
        v_sede text := coalesce(p->>'sede', ''); v_total numeric; v_id text; n_prev int; o jsonb; cat jsonb; pos int; pct numeric := 0; min_st numeric; v_stamp boolean;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if not public.staff_sede(v_sede) then raise exception 'No puedes registrar ventas en esa sede'; end if;
  select data into cat from public.catalog where id = 1;
  if cat->'sedes'->v_sede is null then raise exception 'Sede no válida'; end if;
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Celular inválido'; end if;
  if length(v_name) < 2 or length(v_name) > 60 then raise exception 'Escribe el nombre del cliente'; end if;
  if coalesce(p->>'total', '') !~ '^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'Monto inválido'; end if;
  v_total := (p->>'total')::numeric;
  if v_total > 100000 then raise exception 'Monto inválido'; end if;
  perform pg_advisory_xact_lock(hashtext('mqg:' || v_phone));
  select count(*) into n_prev from public.orders where phone = v_phone and status <> 'cancelado';
  -- ¿gana sello? Se mira lo cobrado; si le tocaba descuento de tarjeta, se compara con el mínimo ya rebajado
  min_st := coalesce((cat->'settings'->>'stampMin')::numeric, 50);
  if not public.mqg_loyalty_open(v_phone) then
    pos := (public.mqg_stamps(v_phone) % 10) + 1;
    pct := case pos when 5 then coalesce((cat->'settings'->>'loyalty5')::numeric, 0) when 10 then coalesce((cat->'settings'->>'loyalty10')::numeric, 0) else 0 end;
  end if;
  v_stamp := v_total >= round(min_st * (1 - pct / 100), 2);
  loop
    v_id := 'MQG-' || public.mqg_code(5);
    exit when not exists (select 1 from public.orders where id = v_id);
  end loop;
  o := jsonb_build_object('id', v_id, 'date', now(), 'channel', 'tienda', 'source', 'tienda',
    'customer', jsonb_build_object('name', v_name, 'phone', v_phone), 'sede', v_sede, 'mode', 'tienda', 'address', '',
    'payment', left(coalesce(p->>'payment', ''), 40), 'notes', '',
    'items', jsonb_build_array(jsonb_build_object('kind', 'manual', 'id', '', 'name', coalesce(nullif(left(btrim(coalesce(p->>'detail', '')), 200), ''), 'Venta en tienda'),
                                                  'qty', 1, 'unit', v_total, 'regular', v_total)),
    'gifts', '[]'::jsonb, 'discounts', '[]'::jsonb, 'regular', v_total, 'subtotal', v_total, 'disc', 0, 'deliveryFee', 0,
    'total', v_total, 'savings', 0, 'status', 'entregado', 'spinUsed', false, 'rewardUsed', null, 'purchaseNumber', n_prev + 1, 'stamp', v_stamp,
    'createdBy', (select email from auth.users where id = auth.uid()));
  insert into public.orders (id, data) values (v_id, o);
  return o || jsonb_build_object('stamps', public.mqg_stamps(v_phone));
end $$;

-- ---------- consultar un cliente (equipo) ----------
create or replace function public.staff_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone);
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  return jsonb_build_object(
    'phone', v_phone,
    'name', coalesce(nullif((select data->>'name' from public.customers where phone = v_phone), ''),
              (select data->'customer'->>'name' from public.orders where phone = v_phone order by created_at desc limit 1)),
    'stamps', public.mqg_stamps(v_phone),
    'loyaltyOpen', public.mqg_loyalty_open(v_phone),
    'profile', coalesce((select data from public.customers where phone = v_phone), '{}'::jsonb),
    'history', coalesce((select jsonb_agg(h.x order by h.created_at desc) from (
        select created_at, jsonb_build_object('id', id, 'date', data->'date', 'sede', sede, 'status', status, 'total', data->'total', 'stamp', data->'stamp',
                 'items', (select jsonb_agg((i->>'qty') || '× ' || (i->>'name')) from jsonb_array_elements(data->'items') i)) as x
          from public.orders where phone = v_phone and public.staff_sede(sede) order by created_at desc limit 20) h), '[]'::jsonb),
    'purchases', (select count(*) from public.orders where phone = v_phone and status <> 'cancelado'),
    'rewards', coalesce((select jsonb_agg(data order by created_at, id) from public.rewards where phone = v_phone and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- datos del cliente para la tarjeta (los ve quien escribe el celular) ----------
-- No incluye nombre, cumpleaños ni notas: solo sellos y premios.
create or replace function public.get_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone);
begin
  if v_phone !~ '^9[0-9]{8}$' then
    return jsonb_build_object('purchases', 0, 'stamps', 0, 'openStamps', 0, 'loyaltyOpen', false, 'rewards', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'purchases', (select count(*) from public.orders where phone = v_phone and status <> 'cancelado'),
    'stamps', public.mqg_stamps(v_phone),
    'openStamps', (select count(*) from public.orders where phone = v_phone and status not in ('cancelado', 'entregado') and coalesce((data->>'stamp')::boolean, true)),
    'loyaltyOpen', public.mqg_loyalty_open(v_phone),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', data->'code', 'prize', data->'prize',
                  'status', status, 'createdAt', data->'createdAt', 'phone', phone) order by created_at, id)
                from public.rewards where phone = v_phone and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- ficha: guardar (dueño y vendedor) ----------
-- Solo cambia los datos que se envían.
create or replace function public.staff_save_customer(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p->>'phone'); cur jsonb; n jsonb := '{}'::jsonb;
        v_mail text := (select email from auth.users where id = auth.uid());
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Celular inválido'; end if;
  insert into public.customers (phone) values (v_phone) on conflict (phone) do nothing;
  select data into cur from public.customers where phone = v_phone for update;
  if p ? 'name' then n := n || jsonb_build_object('name', left(btrim(coalesce(p->>'name', '')), 60)); end if;
  if p ? 'birthday' then
    if coalesce(p->>'birthday', '') <> '' and public.mqg_birthday(p->>'birthday') is null then raise exception 'Cumpleaños no válido'; end if;
    n := n || jsonb_build_object('birthday', coalesce(p->>'birthday', ''));
  end if;
  if p ? 'goal' then n := n || jsonb_build_object('goal', coalesce(public.mqg_goal(p->>'goal'), '')); end if;
  if p ? 'notes' then n := n || jsonb_build_object('notes', left(btrim(coalesce(p->>'notes', '')), 500)); end if;
  if p ? 'consent' then
    n := n || jsonb_build_object('consent', coalesce((p->>'consent')::boolean, false));
    if coalesce((p->>'consent')::boolean, false) is distinct from coalesce((cur->>'consent')::boolean, false) then
      n := n || jsonb_build_object('consentAt', now(), 'consentBy', v_mail);
    end if;
  end if;
  if coalesce((p->>'contacted')::boolean, false) then n := n || jsonb_build_object('contactedAt', now()); end if;
  update public.customers set data = cur || n || jsonb_build_object('updatedBy', v_mail), updated_at = now() where phone = v_phone;
  return (select data || jsonb_build_object('phone', phone) from public.customers where phone = v_phone);
end $$;

-- ---------- cambio de número (solo dueño) ----------
create or replace function public.staff_move_customer(p_from text, p_to text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare f text := public.mqg_phone(p_from); t text := public.mqg_phone(p_to); n_o int; n_r int; old_d jsonb; new_d jsonb;
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede cambiar el número de un cliente'; end if;
  if f !~ '^9[0-9]{8}$' or t !~ '^9[0-9]{8}$' then raise exception 'Celular inválido'; end if;
  if f = t then raise exception 'Es el mismo número'; end if;
  perform pg_advisory_xact_lock(hashtext('mqg:' || least(f, t)));
  perform pg_advisory_xact_lock(hashtext('mqg:' || greatest(f, t)));
  update public.orders set data = jsonb_set(data, '{customer,phone}', to_jsonb(t)) || jsonb_build_object('phoneBefore', f) where phone = f;
  get diagnostics n_o = row_count;
  update public.rewards set data = data || jsonb_build_object('phone', t, 'phoneBefore', f) where phone = f;
  get diagnostics n_r = row_count;
  select data into old_d from public.customers where phone = f;
  if n_o = 0 and n_r = 0 and old_d is null then raise exception 'Ese celular no tiene compras registradas'; end if;
  select data into new_d from public.customers where phone = t;
  -- los datos del número nuevo mandan; los vacíos se completan con los del anterior
  insert into public.customers (phone, data) values (t,
      coalesce(old_d, '{}'::jsonb)
      || coalesce((select jsonb_object_agg(key, value) from jsonb_each(new_d) where value not in ('""'::jsonb, 'null'::jsonb)), '{}'::jsonb)
      || jsonb_build_object('movedFrom', coalesce(old_d->'movedFrom', '[]'::jsonb) || to_jsonb(f), 'movedAt', now()))
    on conflict (phone) do update set data = excluded.data, updated_at = now();
  delete from public.customers where phone = f;
  return jsonb_build_object('orders', n_o, 'rewards', n_r, 'stamps', public.mqg_stamps(t));
end $$;

-- ---------- permisos de las funciones ----------
revoke all on function public.mqg_stamps(text) from public, anon, authenticated;
revoke all on function public.mqg_loyalty_open(text) from public, anon, authenticated;
revoke all on function public.mqg_quote(jsonb, text, text, text) from public, anon, authenticated;
revoke all on function public.staff_save_customer(jsonb) from public, anon;
revoke all on function public.staff_move_customer(text, text) from public, anon;
grant execute on function public.staff_save_customer(jsonb) to authenticated;
grant execute on function public.staff_move_customer(text, text) to authenticated;
