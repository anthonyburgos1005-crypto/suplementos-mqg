-- =====================================================================
--  Suplementos MQG · promos de verano, DNI, "pagado" y ruleta de la tienda
--  Ejecuta este archivo DESPUÉS de 04_fidelidad.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos. Si algún día vuelves a
--  ejecutar 01, 02 o 04, ejecuta este otra vez al final.
--
--  · Promos proteína + quemador: el cliente elige el quemador y su regalo.
--    Precio = proteína + quemador − descuento del quemador, llevado al
--    precio terminado en 9.90 más cercano (299 + 139 − 30 = 408 → 409.90).
--  · DNI: junta los sellos de la misma persona aunque cambie de celular.
--  · El 5 % de la 1ra compra web se aplica a los productos por unidad.
--  · Ruleta: "Vuelve a intentarlo" da otro giro (máximo 3 por pedido).
--  · La primera vez: pone la ruleta de la tienda y quita los precios
--    rebajados de ejemplo. Después respeta lo que cambies en el panel.
-- =====================================================================

-- ---------- ajustes (solo la primera vez) ----------
update public.catalog c set data = jsonb_set(c.data, '{settings}', coalesce(c.data->'settings', '{}'::jsonb)
    || case when c.data->'settings' ? 'combo' then '{}'::jsonb else jsonb_build_object('combo', '{"active":true,"title":"Proteína + quemador","proteins":["p94","p73","p84","p77","p69","p68","p71","p67","p65","p70","p66","p63","p62","p58","p61","p07","p08","p02","p05"],"burners":[{"id":"p75","off":30,"us":true},{"id":"p88","off":30,"us":true},{"id":"p86","off":30,"us":true},{"id":"p87","off":30,"us":true},{"id":"p33","off":15}],"gifts":["Shaker MQG","Straps","Porta proteína"],"cents":0.1,"round":"9.90"}'::jsonb) end
    || '{"v05": true, "v06": true}'::jsonb)
 where id = 1;
update public.catalog c set data = jsonb_set(jsonb_set(c.data, '{prizes}', '[{"id":"w1","label":"¡Perdiste!","type":"none","value":0,"weight":20,"color":"#14161C"},{"id":"w2","label":"Vuelve a intentarlo","type":"retry","value":0,"weight":14,"color":"#F3F3F1"},{"id":"w3","label":"10% dscto.","type":"pct","value":10,"weight":10,"color":"#14161C"},{"id":"w4","label":"Straps","type":"gift","value":"Straps","weight":6,"color":"#F3F3F1"},{"id":"w5","label":"5% dscto.","type":"pct","value":5,"weight":20,"color":"#14161C"},{"id":"w6","label":"Perdiste","type":"none","value":0,"weight":20,"color":"#F3F3F1"},{"id":"w7","label":"15% dscto.","type":"pct","value":15,"weight":3,"color":"#14161C"},{"id":"w8","label":"Botella XB","type":"gift","value":"Botella X-B","weight":7,"color":"#F3F3F1"}]'::jsonb), '{settings,wheelStore}', 'true'::jsonb)
 where id = 1 and not coalesce((c.data->'settings'->>'wheelStore')::boolean, false);
-- precios rebajados de ejemplo (solo si siguen igual que al inicio)
update public.catalog c set data = jsonb_set(jsonb_set(c.data, '{products}', (
    select coalesce(jsonb_agg(case when (x->>'id') || '=' || (x->>'promo') = any (array['p68=119', 'p58=209', 'p24=339', 'p17=215', 'p93=135', 'p75=125', 'p84=379', 'p63=95'])
                                   then x || '{"promo": null}'::jsonb else x end order by ord), '[]'::jsonb)
      from jsonb_array_elements(c.data->'products') with ordinality t(x, ord))), '{settings,promosReal}', 'true'::jsonb)
 where id = 1 and not coalesce((c.data->'settings'->>'promosReal')::boolean, false);

-- ---------- DNI ----------
create or replace function public.mqg_dni_norm(p text) returns text
language sql immutable set search_path = public as $$
  select case when regexp_replace(coalesce(p, ''), '\D', '', 'g') ~ '^[0-9]{8}$' then regexp_replace(p, '\D', '', 'g') end;
$$;
create or replace function public.mqg_dni(p_phone text) returns text
language sql stable security definer set search_path = public as $$
  select public.mqg_dni_norm(data->>'dni') from public.customers where phone = p_phone;
$$;
-- celulares de la misma persona: el suyo y los que se usaron con su DNI
create or replace function public.mqg_phones(p_phone text, p_dni text) returns text[]
language sql stable security definer set search_path = public as $$
  with d as (select coalesce(public.mqg_dni_norm(p_dni), public.mqg_dni(p_phone)) as dni)
  select array(select p_phone
    union select phone from public.customers, d where d.dni is not null and public.customers.data->>'dni' = d.dni
    union select phone from public.orders, d where d.dni is not null and public.orders.data->'customer'->>'dni' = d.dni);
$$;
-- guarda el DNI en la ficha si todavía no tiene uno
create or replace function public.mqg_link_dni(p_phone text, p_dni text) returns void
language sql volatile security definer set search_path = public as $$
  insert into public.customers (phone, data) select p_phone, jsonb_build_object('dni', p_dni) where p_dni is not null
    on conflict (phone) do update set updated_at = now(), data = public.customers.data || jsonb_build_object('dni', p_dni)
     where coalesce(public.customers.data->>'dni', '') = '';
$$;

-- ---------- sellos y compras de la persona (celular + DNI) ----------
create or replace function public.mqg_stamps_d(p_phone text, p_dni text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders
   where phone = any (public.mqg_phones(p_phone, p_dni)) and status = 'entregado' and coalesce((data->>'stamp')::boolean, true);
$$;
create or replace function public.mqg_stamps(p_phone text) returns int
language sql stable security definer set search_path = public as $$ select public.mqg_stamps_d(p_phone, null); $$;
create or replace function public.mqg_loyalty_open_d(p_phone text, p_dni text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders where phone = any (public.mqg_phones(p_phone, p_dni))
                    and status not in ('cancelado', 'entregado') and data->>'loyaltyPos' is not null);
$$;
create or replace function public.mqg_loyalty_open(p_phone text) returns boolean
language sql stable security definer set search_path = public as $$ select public.mqg_loyalty_open_d(p_phone, null); $$;
create or replace function public.mqg_purchases_d(p_phone text, p_dni text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders where phone = any (public.mqg_phones(p_phone, p_dni)) and status <> 'cancelado';
$$;

-- ---------- precio del carrito (misma lógica que la página) ----------
-- ---------- precio de la promo proteína + quemador ----------
-- round = '9.90': se lleva al precio terminado en 9.90 más cercano (438 − 30 = 408 → 409.90)
-- si no: proteína + quemador − descuento − céntimos
create or replace function public.mqg_combo_price(p_reg numeric, p_off numeric, p_cb jsonb) returns numeric
language plpgsql immutable set search_path = public as $$
declare v numeric := p_reg - coalesce(p_off, 0); r numeric;
begin
  if coalesce(p_cb->>'round', '') = '9.90' then
    r := round((v - 9.9) / 10) * 10 + 9.9;
    if r >= p_reg then r := v; end if;
  else
    r := v - coalesce((p_cb->>'cents')::numeric, 0);
  end if;
  return greatest(0, round(r, 2));
end $$;

create or replace function public.mqg_quote(p_cart jsonb, p_sede text, p_mode text, p_phone text, p_dni text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb; st jsonb; cb jsonb; bz jsonb; c jsonb; p jsonb; b jsonb; pk jsonb; z jsonb; g text;
  q int; u numeric; reg numeric; pct numeric;
  lines jsonb := '[]'; gifts jsonb := '[]'; discounts jsonb := '[]';
  regular numeric := 0; subtotal numeric := 0; prod_sub numeric := 0; disc numeric := 0;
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
    elsif c->>'kind' = 'combo' then
      -- promo proteína + quemador
      cb := st->'combo';
      if cb is null or not coalesce((cb->>'active')::boolean, true) then raise exception 'Las promos de proteína + quemador ya no están activas'; end if;
      if not coalesce(cb->'proteins', '[]'::jsonb) ? (c->>'id') then raise exception 'Una promo del carrito ya no está disponible'; end if;
      select x into bz from jsonb_array_elements(cb->'burners') x where x->>'id' = c->>'burner' limit 1;
      if bz is null then raise exception 'Ese quemador ya no está en la promo'; end if;
      select x into p from jsonb_array_elements(cat->'products') x where x->>'id' = c->>'id' and coalesce((x->>'active')::boolean, true) limit 1;
      select x into b from jsonb_array_elements(cat->'products') x where x->>'id' = c->>'burner' and coalesce((x->>'active')::boolean, true) limit 1;
      if p is null or b is null then raise exception 'Una promo del carrito ya no está disponible'; end if;
      g := c->>'gift';
      if g is null or not coalesce(cb->'gifts', '[]'::jsonb) ? g then g := coalesce(cb->'gifts'->>0, ''); end if;
      reg := (p->>'price')::numeric + (b->>'price')::numeric;
      u := public.mqg_combo_price(reg, (bz->>'off')::numeric, cb);
      lines := lines || jsonb_build_object('kind', 'combo', 'id', p->>'id', 'burner', b->>'id', 'gift', g,
        'name', 'Promo ' || (p->>'name') || ' + ' || (b->>'name'), 'detail', coalesce(p->>'detail', ''),
        'qty', q, 'unit', u, 'regular', reg, 'items', jsonb_build_array(p->>'id', b->>'id'));
      if g <> '' then
        gifts := gifts || jsonb_build_object('label', g || case when q > 1 then ' ×' || q else '' end, 'from', 'Promo ' || (p->>'name'));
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
      prod_sub := prod_sub + u * q;
    end if;
    regular := regular + reg * q;
    subtotal := subtotal + u * q;
  end loop;

  -- 1ra compra web (solo productos por unidad) o tarjeta de fidelidad
  n_prev := public.mqg_purchases_d(p_phone, p_dni);
  n_st := public.mqg_stamps_d(p_phone, p_dni);
  min_st := coalesce((st->>'stampMin')::numeric, 50);
  v_stamp := subtotal >= min_st;          -- ¿esta compra gana sello (y puede usar la tarjeta)?
  pct := 0;
  if n_prev = 0 and coalesce((st->>'firstPct')::numeric, 0) > 0 then
    if prod_sub > 0 then
      pct := (st->>'firstPct')::numeric;
      discounts := discounts || jsonb_build_object('label', '1ra compra web −' || pct || '%', 'amount', round(prod_sub * pct / 100, 2));
    end if;
  elsif v_stamp and not public.mqg_loyalty_open_d(p_phone, p_dni) then
    pos := (n_st % 10) + 1;
    if pos = 5 then pct := coalesce((st->>'loyalty5')::numeric, 0);
    elsif pos = 10 then pct := coalesce((st->>'loyalty10')::numeric, 0); end if;
    if pct > 0 then
      loy_pos := pos;
      discounts := discounts || jsonb_build_object('label', 'Tarjeta MQG · ' || pos || 'ª compra −' || pct || '%', 'amount', round(subtotal * pct / 100, 2));
    end if;
  end if;

  -- premio de la ruleta pendiente (el más antiguo, solo de este celular)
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
create or replace function public.mqg_quote(p_cart jsonb, p_sede text, p_mode text, p_phone text)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.mqg_quote(p_cart, p_sede, p_mode, p_phone, null);
$$;

-- ---------- hacer un pedido ----------
create or replace function public.place_order(p_cart jsonb, p_info jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text; v_name text; v_sede text; v_mode text; v_pay text; v_dni text; d_card text; d_old text;
  cat jsonb; c jsonb; l jsonb; q jsonb; o jsonb; v_id text; pid text; v_qty int; pname text; recent int; pf jsonb;
begin
  v_phone := public.mqg_phone(p_info->>'phone');
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Escribe un celular válido de 9 dígitos.'; end if;
  v_name := btrim(coalesce(p_info->>'name', ''));
  if length(v_name) < 2 or length(v_name) > 60 then raise exception 'Escribe tu nombre.'; end if;
  v_dni := public.mqg_dni_norm(p_info->>'dni');
  if coalesce(btrim(p_info->>'dni'), '') <> '' and v_dni is null then raise exception 'El DNI debe tener 8 números.'; end if;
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

-- ---------- ruleta ----------
create or replace function public.spin(p_order text, p_phone text, p_dry boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.mqg_phone(p_phone); o record; cat jsonb; z jsonb; r numeric; rw jsonb; v_id text; n_retry int;
begin
  select * into o from public.orders where upper(id) = upper(btrim(coalesce(p_order, ''))) for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'No encontramos ese código de pedido.'); end if;
  if o.phone <> v_phone then return jsonb_build_object('ok', false, 'msg', 'El celular no coincide con el pedido.'); end if;
  if o.status = 'cancelado' then return jsonb_build_object('ok', false, 'msg', 'Ese pedido fue cancelado.'); end if;
  if o.status <> 'entregado' then
    return jsonb_build_object('ok', false, 'wait', true, 'msg', 'Tu giro se activa cuando tu pedido esté pagado. Guarda tu código ' || o.id || ' y vuelve ese día.');
  end if;
  if o.spin_used then return jsonb_build_object('ok', false, 'msg', 'Este pedido ya usó su giro. ¡Te esperamos en tu próxima compra!'); end if;
  if p_dry then
    return jsonb_build_object('ok', true, 'order', jsonb_build_object('id', o.id, 'customer', o.data->'customer'));
  end if;

  select data into cat from public.catalog where id = 1;
  n_retry := coalesce((o.data->>'retries')::int, 0);
  r := random();
  with p as (
    select x, sum((x->>'weight')::numeric) over (order by ord) as cum, sum((x->>'weight')::numeric) over () as tot
      from jsonb_array_elements(cat->'prizes') with ordinality t(x, ord)
     where coalesce((x->>'weight')::numeric, 0) > 0 and not (x->>'type' = 'retry' and n_retry >= 3))
  select x into z from p where cum >= r * tot order by cum limit 1;
  if z is null then return jsonb_build_object('ok', false, 'msg', 'La ruleta no tiene premios configurados.'); end if;

  -- "Vuelve a intentarlo": no gasta el giro
  if z->>'type' = 'retry' then
    update public.orders set data = data || jsonb_build_object('retries', n_retry + 1) where id = o.id;
    return jsonb_build_object('ok', true, 'prize', z, 'reward', null, 'again', true);
  end if;
  -- "Perdiste": usa el giro, pero no crea premio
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

-- ---------- venta en tienda ----------
create or replace function public.store_sale(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p->>'phone'); v_name text := btrim(coalesce(p->>'name', ''));
        v_sede text := coalesce(p->>'sede', ''); v_total numeric; v_id text; n_prev int; o jsonb; cat jsonb; pos int; pct numeric := 0; min_st numeric; v_stamp boolean;
        v_dni text := public.mqg_dni_norm(p->>'dni'); d_card text;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if not public.staff_sede(v_sede) then raise exception 'No puedes registrar ventas en esa sede'; end if;
  select data into cat from public.catalog where id = 1;
  if cat->'sedes'->v_sede is null then raise exception 'Sede no válida'; end if;
  if v_phone !~ '^9[0-9]{8}$' then raise exception 'Celular inválido'; end if;
  if coalesce(btrim(p->>'dni'), '') <> '' and v_dni is null then raise exception 'El DNI debe tener 8 números'; end if;
  if length(v_name) < 2 or length(v_name) > 60 then raise exception 'Escribe el nombre del cliente'; end if;
  if coalesce(p->>'total', '') !~ '^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'Monto inválido'; end if;
  v_total := (p->>'total')::numeric;
  if v_total > 100000 then raise exception 'Monto inválido'; end if;
  perform pg_advisory_xact_lock(hashtext('mqg:' || v_phone));
  d_card := coalesce(v_dni, public.mqg_dni(v_phone));
  n_prev := public.mqg_purchases_d(v_phone, d_card);
  -- ¿gana sello? Se mira lo cobrado; si le tocaba descuento de tarjeta, se compara con el mínimo ya rebajado
  min_st := coalesce((cat->'settings'->>'stampMin')::numeric, 50);
  if not public.mqg_loyalty_open_d(v_phone, d_card) then
    pos := (public.mqg_stamps_d(v_phone, d_card) % 10) + 1;
    pct := case pos when 5 then coalesce((cat->'settings'->>'loyalty5')::numeric, 0) when 10 then coalesce((cat->'settings'->>'loyalty10')::numeric, 0) else 0 end;
  end if;
  v_stamp := v_total >= round(min_st * (1 - pct / 100), 2);
  loop
    v_id := 'MQG-' || public.mqg_code(5);
    exit when not exists (select 1 from public.orders where id = v_id);
  end loop;
  o := jsonb_build_object('id', v_id, 'date', now(), 'channel', 'tienda', 'source', 'tienda',
    'customer', jsonb_strip_nulls(jsonb_build_object('name', v_name, 'phone', v_phone, 'dni', d_card)), 'sede', v_sede, 'mode', 'tienda', 'address', '',
    'payment', left(coalesce(p->>'payment', ''), 40), 'notes', '',
    'items', jsonb_build_array(jsonb_build_object('kind', 'manual', 'id', '', 'name', coalesce(nullif(left(btrim(coalesce(p->>'detail', '')), 200), ''), 'Venta en tienda'),
                                                  'qty', 1, 'unit', v_total, 'regular', v_total)),
    'gifts', '[]'::jsonb, 'discounts', '[]'::jsonb, 'regular', v_total, 'subtotal', v_total, 'disc', 0, 'deliveryFee', 0,
    'total', v_total, 'savings', 0, 'status', 'entregado', 'spinUsed', false, 'rewardUsed', null, 'purchaseNumber', n_prev + 1, 'stamp', v_stamp,
    'createdBy', (select email from auth.users where id = auth.uid()));
  insert into public.orders (id, data) values (v_id, o);
  perform public.mqg_link_dni(v_phone, v_dni);
  return o || jsonb_build_object('stamps', public.mqg_stamps_d(v_phone, d_card));
end $$;

-- ---------- consultar un cliente (equipo): por celular o por DNI ----------
create or replace function public.staff_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_in text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); v_phone text; v_dni text; ph text[];
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if v_in ~ '^[0-9]{8}$' then
    v_dni := v_in;
    v_phone := coalesce((select phone from public.customers where data->>'dni' = v_dni order by updated_at desc limit 1),
                        (select phone from public.orders where data->'customer'->>'dni' = v_dni order by created_at desc limit 1));
    if v_phone is null then raise exception 'No hay compras con el DNI %', v_dni; end if;
  else
    v_phone := public.mqg_phone(p_phone);
    v_dni := coalesce(public.mqg_dni(v_phone), (select data->'customer'->>'dni' from public.orders where phone = v_phone and data->'customer' ? 'dni' order by created_at desc limit 1));
  end if;
  ph := public.mqg_phones(v_phone, v_dni);
  return jsonb_build_object(
    'phone', v_phone, 'dni', v_dni, 'phones', to_jsonb(ph),
    'name', coalesce(nullif((select data->>'name' from public.customers where phone = v_phone), ''),
              (select data->'customer'->>'name' from public.orders where phone = any (ph) order by created_at desc limit 1)),
    'stamps', public.mqg_stamps_d(v_phone, v_dni),
    'loyaltyOpen', public.mqg_loyalty_open_d(v_phone, v_dni),
    'profile', coalesce((select data from public.customers where phone = v_phone), '{}'::jsonb),
    'history', coalesce((select jsonb_agg(h.x order by h.created_at desc) from (
        select created_at, jsonb_build_object('id', id, 'date', data->'date', 'sede', sede, 'status', status, 'total', data->'total', 'stamp', data->'stamp', 'phone', phone,
                 'items', (select jsonb_agg((i->>'qty') || '× ' || (i->>'name')) from jsonb_array_elements(data->'items') i)) as x
          from public.orders where phone = any (ph) and public.staff_sede(sede) order by created_at desc limit 20) h), '[]'::jsonb),
    'purchases', public.mqg_purchases_d(v_phone, v_dni),
    'rewards', coalesce((select jsonb_agg(data order by created_at, id) from public.rewards where phone = any (ph) and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- datos del cliente para la tarjeta (los ve quien escribe el celular) ----------
-- No incluye nombre, DNI, cumpleaños ni notas: solo sellos y premios.
create or replace function public.get_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone); ph text[];
begin
  if v_phone !~ '^9[0-9]{8}$' then
    return jsonb_build_object('purchases', 0, 'stamps', 0, 'openStamps', 0, 'loyaltyOpen', false, 'rewards', '[]'::jsonb);
  end if;
  ph := public.mqg_phones(v_phone, null);
  return jsonb_build_object(
    'purchases', public.mqg_purchases_d(v_phone, null),
    'stamps', public.mqg_stamps_d(v_phone, null),
    'openStamps', (select count(*) from public.orders where phone = any (ph) and status not in ('cancelado', 'entregado') and coalesce((data->>'stamp')::boolean, true)),
    'loyaltyOpen', public.mqg_loyalty_open_d(v_phone, null),
    'hasDni', public.mqg_dni(v_phone) is not null,
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', data->'code', 'prize', data->'prize',
                  'status', status, 'createdAt', data->'createdAt', 'phone', phone) order by created_at, id)
                from public.rewards where phone = v_phone and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- ficha: guardar (dueño y vendedor) ----------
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
  if p ? 'dni' then
    if coalesce(btrim(p->>'dni'), '') <> '' and public.mqg_dni_norm(p->>'dni') is null then raise exception 'El DNI debe tener 8 números'; end if;
    n := n || jsonb_build_object('dni', coalesce(public.mqg_dni_norm(p->>'dni'), ''));
  end if;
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

-- ---------- permisos de las funciones ----------
revoke all on function public.mqg_dni_norm(text) from public, anon, authenticated;
revoke all on function public.mqg_dni(text) from public, anon, authenticated;
revoke all on function public.mqg_phones(text, text) from public, anon, authenticated;
revoke all on function public.mqg_link_dni(text, text) from public, anon, authenticated;
revoke all on function public.mqg_stamps_d(text, text) from public, anon, authenticated;
revoke all on function public.mqg_stamps(text) from public, anon, authenticated;
revoke all on function public.mqg_loyalty_open_d(text, text) from public, anon, authenticated;
revoke all on function public.mqg_loyalty_open(text) from public, anon, authenticated;
revoke all on function public.mqg_purchases_d(text, text) from public, anon, authenticated;
revoke all on function public.mqg_combo_price(numeric, numeric, jsonb) from public, anon, authenticated;
revoke all on function public.mqg_quote(jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function public.mqg_quote(jsonb, text, text, text) from public, anon, authenticated;
