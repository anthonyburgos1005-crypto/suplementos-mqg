-- =====================================================================
--  Suplementos MQG · venta en tienda con productos, DNI en la web y control de premios
--  Ejecuta este archivo DESPUÉS de 13_fechas_promos.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  Qué hace:
--  1. Venta en tienda: guarda qué productos se llevó y descuenta el stock de la sede
--     (con "stock libre" activado no descuenta nada).
--  2. Web: la ruleta, la Tarjeta MQG y el carrito aceptan el celular o el DNI.
--  3. Premios: el equipo ve los premios de su sede y los marca como entregados.
--     Solo el dueño puede devolver un premio a "en espera".
--  No toca: productos, precios, promos, clientes, pedidos, premios ganados ni stock.
--  Si algún día vuelves a ejecutar 02, 04, 05, 12 o 13, ejecuta después el 14.
-- =====================================================================

-- ---------- 1. total del pedido: el premio también se encuentra por DNI ----------
create or replace function public.mqg_quote(p_cart jsonb, p_sede text, p_mode text, p_phone text, p_dni text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb; st jsonb; cb jsonb; bz jsonb; c jsonb; p jsonb; b jsonb; pk jsonb; z jsonb; g text;
  q int; u numeric; reg numeric; pct numeric;
  lines jsonb := '[]'; gifts jsonb := '[]'; discounts jsonb := '[]';
  regular numeric := 0; subtotal numeric := 0; prod_sub numeric := 0; disc numeric := 0;
  n_prev int; pos int; n_st int; min_st numeric; v_stamp boolean; loy_pos int := null; rw record; reward_id text := null;
  free_ship boolean := false; base_fee numeric; fee numeric; total numeric; sm jsonb; sm_off numeric := 0; first_base numeric;
begin
  select data into cat from public.catalog where id = 1;
  if cat is null then raise exception 'La tienda aún no está configurada'; end if;
  st := cat->'settings';
  cat := jsonb_set(cat, '{packs}', public.mqg_live_packs(cat->'packs'));   -- solo las promos que están en fecha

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
  -- descuento inteligente: promos armadas con productos sueltos, o descuento por monto
  sm := public.mqg_smart(cat, p_cart, case when n_prev = 0 then coalesce((st->>'firstPct')::numeric, 0) else 0 end);
  sm_off := (sm->>'off')::numeric;
  first_base := case when sm_off > 0 then (sm->>'base')::numeric else prod_sub end;
  for z in select * from jsonb_array_elements(sm->'matches') loop
    discounts := discounts || jsonb_build_object('label', 'Armaste: ' || (z->>'name'), 'amount', (z->>'save')::numeric);
    if coalesce(z->>'gift', '') <> '' then gifts := gifts || jsonb_build_object('label', z->>'gift', 'from', z->>'name'); end if;
  end loop;
  if (sm->>'level')::numeric > 0 then
    discounts := discounts || jsonb_build_object('label', 'Descuento por juntar productos', 'amount', (sm->>'level')::numeric);
  end if;
  pct := 0;
  if n_prev = 0 and coalesce((st->>'firstPct')::numeric, 0) > 0 then
    if first_base > 0 then
      pct := (st->>'firstPct')::numeric;
      discounts := discounts || jsonb_build_object('label', '1ra compra web −' || pct || '%', 'amount', round(first_base * pct / 100, 2));
    end if;
  elsif v_stamp and not public.mqg_loyalty_open_d(p_phone, p_dni) then
    pos := (n_st % 10) + 1;
    if pos = 5 then pct := coalesce((st->>'loyalty5')::numeric, 0);
    elsif pos = 10 then pct := coalesce((st->>'loyalty10')::numeric, 0); end if;
    if pct > 0 then
      loy_pos := pos;
      discounts := discounts || jsonb_build_object('label', 'Tarjeta MQG · ' || pos || 'ª compra −' || pct || '%', 'amount', round((subtotal - sm_off) * pct / 100, 2));
    end if;
  end if;

  -- premio de la ruleta pendiente (el más antiguo, de su celular o de los que usó con su DNI)
  if subtotal > 0 then
    select id, data into rw from public.rewards where phone = any (public.mqg_phones(p_phone, p_dni)) and status = 'pendiente' order by created_at, id limit 1;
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

-- ---------- 2. ruleta: código de pedido + celular o DNI ----------
create or replace function public.spin(p_order text, p_phone text, p_dry boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.mqg_phone(p_phone); o record; cat jsonb; z jsonb; r numeric; rw jsonb; v_id text; n_retry int;
begin
  select * into o from public.orders where upper(id) = upper(btrim(coalesce(p_order, ''))) for update;
  if not found then return jsonb_build_object('ok', false, 'msg', 'No encontramos ese código de pedido.'); end if;
  if v_phone ~ '^[0-9]{8}$' then
    if coalesce(o.data->'customer'->>'dni', '') <> v_phone and coalesce(public.mqg_dni(o.phone), '') <> v_phone then
      return jsonb_build_object('ok', false, 'msg', 'El DNI no coincide con el pedido. Prueba con el celular de la compra.');
    end if;
  elsif o.phone <> v_phone then return jsonb_build_object('ok', false, 'msg', 'El celular no coincide con el pedido.'); end if;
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

-- ---------- 3. tarjeta del cliente: por celular o por DNI ----------
-- Igual que antes: solo sellos y premios. No muestra nombre, celular, cumpleaños ni notas.
drop function if exists public.get_customer(text);
create or replace function public.get_customer(p_phone text, p_dni text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone); v_dni text := public.mqg_dni_norm(p_dni); ph text[];
begin
  if v_phone ~ '^[0-9]{8}$' then v_dni := v_phone; v_phone := ''; end if;
  if v_phone !~ '^9[0-9]{8}$' and (v_phone <> '' or v_dni is null) then
    return jsonb_build_object('purchases', 0, 'stamps', 0, 'openStamps', 0, 'loyaltyOpen', false, 'rewards', '[]'::jsonb);
  end if;
  ph := array_remove(public.mqg_phones(v_phone, v_dni), '');
  return jsonb_build_object(
    'purchases', (select count(*) from public.orders where phone = any (ph) and status <> 'cancelado'),
    'stamps', (select count(*) from public.orders where phone = any (ph) and status = 'entregado' and coalesce((data->>'stamp')::boolean, true)),
    'openStamps', (select count(*) from public.orders where phone = any (ph) and status not in ('cancelado', 'entregado') and coalesce((data->>'stamp')::boolean, true)),
    'loyaltyOpen', exists (select 1 from public.orders where phone = any (ph) and status not in ('cancelado', 'entregado') and data->>'loyaltyPos' is not null),
    'hasDni', v_dni is not null or public.mqg_dni(v_phone) is not null,
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', data->'code', 'prize', data->'prize',
                  'status', status, 'createdAt', data->'createdAt') order by created_at, id)
                from public.rewards where phone = any (ph) and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- 4. venta en tienda con productos ----------
create or replace function public.store_sale(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p->>'phone'); v_name text := btrim(coalesce(p->>'name', ''));
        v_sede text := coalesce(p->>'sede', ''); v_total numeric; v_id text; n_prev int; o jsonb; cat jsonb; pos int; pct numeric := 0; min_st numeric; v_stamp boolean;
        v_dni text := public.mqg_dni_norm(p->>'dni'); d_card text; v_free boolean; me text;
        c jsonb; l jsonb; q jsonb; pid text; pname text; cart jsonb := '[]'; lines jsonb := '[]'; discs jsonb := '[]'; gifts jsonb := '[]';
        v_reg numeric := 0; v_sub numeric := 0; v_dsum numeric := 0; v_rw text := coalesce(p->>'reward', '');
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
  v_free := coalesce((cat->'settings'->>'noStock')::boolean, false);
  select email into me from auth.users where id = auth.uid();
  perform pg_advisory_xact_lock(hashtext('mqg:' || v_phone));
  d_card := coalesce(v_dni, public.mqg_dni(v_phone));
  n_prev := public.mqg_purchases_d(v_phone, d_card);
  loop
    v_id := 'MQG-' || public.mqg_code(5);
    exit when not exists (select 1 from public.orders where id = v_id);
  end loop;

  if jsonb_typeof(p->'items') = 'array' and jsonb_array_length(p->'items') > 0 then
    if jsonb_array_length(p->'items') > 40 then raise exception 'Son demasiados productos en una sola venta'; end if;
    for c in select * from jsonb_array_elements(p->'items') loop
      if coalesce(c->>'qty', '') !~ '^[0-9]{1,2}$' or (c->>'qty')::int < 1 then raise exception 'Revisa las cantidades'; end if;
      if c->>'kind' = 'manual' then
        if length(btrim(coalesce(c->>'name', ''))) < 2 or coalesce(c->>'price', '') !~ '^[0-9]{1,6}(\.[0-9]{1,2})?$' then raise exception 'Escribe el nombre y el precio del producto'; end if;
        l := jsonb_build_object('kind', 'manual', 'id', '', 'name', left(btrim(c->>'name'), 120), 'detail', '', 'qty', (c->>'qty')::int, 'unit', (c->>'price')::numeric, 'regular', (c->>'price')::numeric);
        lines := lines || l; v_reg := v_reg + (c->>'price')::numeric * (c->>'qty')::int; v_sub := v_sub + (c->>'price')::numeric * (c->>'qty')::int;
      elsif c->>'kind' in ('product', 'pack') then
        cart := cart || jsonb_build_object('kind', c->>'kind', 'id', c->>'id', 'qty', (c->>'qty')::int);
      else raise exception 'Producto no válido'; end if;
    end loop;
    if jsonb_array_length(cart) > 0 then
      -- los precios salen del catálogo, no de la pantalla
      q := public.mqg_quote(cart, v_sede, 'recojo', v_phone, d_card);
      lines := (q->'lines') || lines; v_reg := v_reg + (q->>'regular')::numeric; v_sub := v_sub + (q->>'subtotal')::numeric;
      if not v_free then
        for l in select * from jsonb_array_elements(q->'lines') loop
          for pid in select jsonb_array_elements_text(l->'items') loop
            update public.stock set qty = qty - (l->>'qty')::int where product_id = pid and sede = v_sede and qty >= (l->>'qty')::int;
            if not found then
              select x->>'name' into pname from jsonb_array_elements(cat->'products') x where x->>'id' = pid;
              raise exception 'Sin stock suficiente de % en %', coalesce(pname, pid), cat->'sedes'->v_sede->>'name';
            end if;
          end loop;
        end loop;
      end if;
    end if;
    if jsonb_typeof(p->'discounts') = 'array' then
      for c in select * from jsonb_array_elements(p->'discounts') limit 10 loop
        if coalesce(c->>'amount', '') !~ '^-?[0-9]{1,6}(\.[0-9]+)?$' then raise exception 'Descuento no válido'; end if;
        discs := discs || jsonb_build_object('label', left(coalesce(c->>'label', ''), 120), 'amount', round((c->>'amount')::numeric, 2));
        v_dsum := v_dsum + round((c->>'amount')::numeric, 2);
      end loop;
    end if;
    -- la cuenta tiene que cuadrar con los precios del catálogo; si no, la pantalla estaba desactualizada
    if abs(greatest(0, v_sub - v_dsum) - v_total) > 0.02 then raise exception 'Los precios cambiaron mientras registrabas la venta. Recarga la página y vuelve a intentarlo.'; end if;
    if jsonb_typeof(p->'gifts') = 'array' then
      select coalesce(jsonb_agg(left(g, 120)), '[]'::jsonb) into gifts from (select g from jsonb_array_elements_text(p->'gifts') g limit 20) t;
    end if;
    -- sello: cuenta lo que lleva, menos lo que se rebajó a mano
    select v_sub - coalesce(sum(greatest(0, (d->>'amount')::numeric)), 0) into min_st from jsonb_array_elements(discs) d where d->>'label' like 'Ajuste en tienda%';
    v_stamp := min_st >= coalesce((cat->'settings'->>'stampMin')::numeric, 50);
  else
    -- venta sin detalle de productos (como antes)
    min_st := coalesce((cat->'settings'->>'stampMin')::numeric, 50);
    if not public.mqg_loyalty_open_d(v_phone, d_card) then
      pos := (public.mqg_stamps_d(v_phone, d_card) % 10) + 1;
      pct := case pos when 5 then coalesce((cat->'settings'->>'loyalty5')::numeric, 0) when 10 then coalesce((cat->'settings'->>'loyalty10')::numeric, 0) else 0 end;
    end if;
    v_stamp := v_total >= round(min_st * (1 - pct / 100), 2);
    v_reg := v_total; v_sub := v_total;
    lines := jsonb_build_array(jsonb_build_object('kind', 'manual', 'id', '', 'name', coalesce(nullif(left(btrim(coalesce(p->>'detail', '')), 200), ''), 'Venta en tienda'), 'qty', 1, 'unit', v_total, 'regular', v_total));
  end if;

  -- premio de la ruleta que se entrega con esta venta
  if v_rw <> '' then
    update public.rewards
       set data = data || jsonb_build_object('status', 'canjeado', 'redeemedOrder', v_id, 'redeemedAt', now(), 'redeemedSede', v_sede, 'redeemedBy', me)
     where id = v_rw and status = 'pendiente' and phone = any (public.mqg_phones(v_phone, d_card));
    if not found then raise exception 'Ese premio ya se entregó o no es de este cliente'; end if;
  end if;

  o := jsonb_build_object('id', v_id, 'date', now(), 'channel', 'tienda', 'source', 'tienda',
    'customer', jsonb_strip_nulls(jsonb_build_object('name', v_name, 'phone', v_phone, 'dni', d_card)), 'sede', v_sede, 'mode', 'tienda', 'address', '',
    'payment', left(coalesce(p->>'payment', ''), 40), 'notes', case when lines->0->>'name' = btrim(coalesce(p->>'detail', '')) then '' else left(btrim(coalesce(p->>'detail', '')), 200) end,
    'items', lines, 'gifts', gifts, 'discounts', discs, 'regular', v_reg, 'subtotal', v_sub, 'disc', v_sub - v_total, 'deliveryFee', 0,
    'total', v_total, 'savings', v_reg - v_total, 'status', 'entregado', 'spinUsed', false, 'rewardUsed', nullif(v_rw, ''), 'purchaseNumber', n_prev + 1, 'stamp', v_stamp,
    'createdBy', me);
  if v_free then o := o || jsonb_build_object('stockFree', true); end if;
  insert into public.orders (id, data) values (v_id, o);
  perform public.mqg_link_dni(v_phone, v_dni);
  return o || jsonb_build_object('stamps', public.mqg_stamps_d(v_phone, d_card));
end $$;

-- ---------- 5. control de premios ----------
-- El vendedor ve los premios ganados, usados o entregados en su sede. No puede cambiarlos por su cuenta: solo con la función de abajo.
drop policy if exists "premios vendedor" on public.rewards;
create policy "premios vendedor" on public.rewards for select to authenticated using (
  public.staff_sede(data->>'redeemedSede')
  or exists (select 1 from public.orders o where o.id in (rewards.data->>'orderId', rewards.data->>'redeemedOrder') and public.staff_sede(o.sede)));

create or replace function public.staff_reward_set(p_id text, p_status text, p_sede text default '')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r record; me text; d jsonb;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  select email into me from auth.users where id = auth.uid();
  select * into r from public.rewards where id = p_id for update;
  if not found then raise exception 'Ese premio no existe'; end if;
  if p_status = 'entregado' then
    if r.status <> 'pendiente' then raise exception 'Ese premio ya fue entregado o anulado'; end if;
    if coalesce(p_sede, '') <> '' and not public.staff_sede(p_sede) then raise exception 'No puedes entregar premios en esa sede'; end if;
    d := r.data || jsonb_build_object('status', 'canjeado', 'redeemedAt', now(), 'redeemedOrder', 'tienda', 'redeemedSede', coalesce(p_sede, ''), 'redeemedBy', me);
  elsif p_status = 'espera' then
    if not public.is_admin() then raise exception 'Solo el dueño puede devolver un premio a espera'; end if;
    if r.status = 'pendiente' then raise exception 'Ese premio ya está en espera'; end if;
    if r.status = 'canjeado' and coalesce(r.data->>'redeemedOrder', 'tienda') <> 'tienda' then
      raise exception 'Ese premio se usó en el pedido %. Cancela ese pedido y el premio vuelve solo.', r.data->>'redeemedOrder';
    end if;
    d := (r.data - 'redeemedAt' - 'redeemedOrder' - 'redeemedSede' - 'redeemedBy' - 'voidedAt') || jsonb_build_object('status', 'pendiente');
  else raise exception 'Estado no válido'; end if;
  -- queda anotado quién hizo cada cambio
  d := d || jsonb_build_object('log', coalesce(r.data->'log', '[]'::jsonb) || jsonb_build_object('at', now(), 'by', me, 'to', p_status));
  update public.rewards set data = d where id = p_id;
  return d;
end $$;

-- ---------- permisos ----------
revoke all on function public.mqg_quote(jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function public.get_customer(text, text) from public;
grant execute on function public.get_customer(text, text) to anon, authenticated;
revoke all on function public.store_sale(jsonb) from public, anon;
grant execute on function public.store_sale(jsonb) to authenticated;
revoke all on function public.staff_reward_set(text, text, text) from public, anon;
grant execute on function public.staff_reward_set(text, text, text) to authenticated;

update public.catalog set data = jsonb_set(data, '{settings,v14}', 'true'::jsonb), updated_at = now() where id = 1;
notify pgrst, 'reload schema';

select 'listo: venta en tienda, DNI y premios ACTIVADOS' as estado,
       (select count(*) from public.rewards where status = 'pendiente') as premios_en_espera,
       (select count(*) from public.rewards where status = 'canjeado') as premios_entregados;
