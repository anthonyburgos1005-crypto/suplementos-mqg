-- =====================================================================
--  Suplementos MQG · descuento inteligente, código por WhatsApp desde la
--  ficha y botón para reiniciar clientes
--  Ejecuta este archivo DESPUÉS de 11_stock_libre.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  Qué hace:
--   1. Descuento cuando el cliente agrega productos uno por uno:
--      · si juntos forman una promo o combo, paga el precio de esa promo;
--      · si no, desde S/ 180 con 2 productos o más: −S/ 30;
--      · si se parecen a una promo y suman desde S/ 120: −S/ 20.
--      Se aplica el que más le conviene. Se cambia en el panel:
--      Promos y flyers → Descuento por juntar productos.
--   2. La ficha del cliente sabe si cada compra ya usó su giro.
--   3. Botón "Reiniciar clientes" (solo dueño), con copia de respaldo.
--      ESTE ARCHIVO NO BORRA A NADIE: solo crea el botón.
--  No toca: productos, precios, promos, sedes, stock, equipo ni pedidos.
-- =====================================================================

-- ---------- 1. descuento inteligente (igual que smartOf en js/store.js) ----------
-- q: {producto: cantidad} · pm: {producto: {u: precio, cat: categoría}}
create or replace function public.mqg_loose_sum(q jsonb, pm jsonb) returns numeric
language sql immutable set search_path = public as $$
  select coalesce(sum(e.value::numeric * (pm->e.key->>'u')::numeric), 0) from jsonb_each_text(q) e;
$$;

create or replace function public.mqg_smart_level(q jsonb, pm jsonb, packs jsonb, cfg jsonb) returns numeric
language plpgsql immutable set search_path = public as $$
declare n int; s numeric; cats text[]; pk jsonb; pc text[];
begin
  select coalesce(sum(value::int), 0), array_agg(distinct pm->key->>'cat') filter (where value::int > 0) into n, cats from jsonb_each_text(q);
  s := public.mqg_loose_sum(q, pm);
  if n < greatest(1, (cfg->>'units')::int) then return 0; end if;
  if (cfg->>'off')::numeric > 0 and s >= (cfg->>'min')::numeric then return least((cfg->>'off')::numeric, s); end if;
  if (cfg->>'simOff')::numeric > 0 and s >= (cfg->>'simMin')::numeric then
    for pk in select * from jsonb_array_elements(packs) loop
      select array_agg(distinct coalesce(pm->i->>'cat', '?')) into pc from jsonb_array_elements_text(pk->'items') i;
      if cardinality(pc) > 1 and pc <@ cats then return least((cfg->>'simOff')::numeric, s); end if;
    end loop;
  end if;
  return 0;
end $$;

create or replace function public.mqg_smart(cat jsonb, p_cart jsonb, p_pct numeric) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  cfg jsonb := '{"on": true, "min": 180, "off": 30, "units": 2, "simMin": 120, "simOff": 20}'::jsonb || coalesce(cat->'settings'->'smart', '{}'::jsonb);
  cb jsonb := cat->'settings'->'combo'; pm jsonb; packs jsonb; loose jsonb; lft jsonb; need jsonb; best jsonb; best_need jsonb;
  pk jsonb; bz jsonb; a text; sv numeric; saved numeric := 0; matches jsonb := '[]'; e record;
  s_all numeric; s_rest numeric; lv_rest numeric; lv_all numeric; reg numeric; pc numeric := coalesce(p_pct, 0) / 100;
begin
  if not coalesce((cfg->>'on')::boolean, true) then return '{"off": 0, "base": 0, "level": 0, "matches": []}'::jsonb; end if;
  select jsonb_object_agg(t.id, t.v) into loose from (
    select x->>'id' as id, sum((x->>'qty')::int) as v from jsonb_array_elements(p_cart) x
     where coalesce(x->>'kind', 'product') not in ('pack', 'combo') group by 1) t;
  if loose is null then return '{"off": 0, "base": 0, "level": 0, "matches": []}'::jsonb; end if;
  select jsonb_object_agg(x->>'id', jsonb_build_object('name', x->>'name', 'price', (x->>'price')::numeric, 'cat', x->>'cat',
      'u', case when coalesce(nullif(x->>'promo', '')::numeric, 0) > 0 and nullif(x->>'promo', '')::numeric < (x->>'price')::numeric
                then nullif(x->>'promo', '')::numeric else (x->>'price')::numeric end)) into pm
    from jsonb_array_elements(cat->'products') x;
  select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb) into packs from jsonb_array_elements(cat->'packs') with ordinality x(v, n)
    where coalesce((x.v->>'active')::boolean, true) and jsonb_array_length(x.v->'items') > 1;
  lft := loose;

  for n in 1..20 loop
    best := null;
    for pk in select x.v from jsonb_array_elements(packs) with ordinality x(v, n) order by x.n loop
      select jsonb_object_agg(t.i, t.c) into need from (select i, count(*) as c from jsonb_array_elements_text(pk->'items') i group by i) t;
      if exists (select 1 from jsonb_each_text(need) d where not pm ? d.key or coalesce((lft->>d.key)::int, 0) < d.value::int) then continue; end if;
      sv := round(public.mqg_loose_sum(need, pm) - (pk->>'price')::numeric, 2);
      if sv > 0 and (best is null or sv > (best->>'save')::numeric) then
        best := jsonb_build_object('name', pk->>'name', 'save', sv, 'gift', coalesce(pk->>'gift', '')); best_need := need;
      end if;
    end loop;
    if cb is not null and coalesce((cb->>'active')::boolean, true) then
      for a in select jsonb_array_elements_text(coalesce(cb->'proteins', '[]'::jsonb)) loop
        if coalesce((lft->>a)::int, 0) <= 0 then continue; end if;
        for bz in select * from jsonb_array_elements(coalesce(cb->'burners', '[]'::jsonb)) loop
          if coalesce((lft->>(bz->>'id'))::int, 0) <= 0 or bz->>'id' = a then continue; end if;
          reg := (pm->a->>'price')::numeric + (pm->(bz->>'id')->>'price')::numeric;
          sv := round((pm->a->>'u')::numeric + (pm->(bz->>'id')->>'u')::numeric - public.mqg_combo_price(reg, (bz->>'off')::numeric, cb), 2);
          if sv > 0 and (best is null or sv > (best->>'save')::numeric) then
            best := jsonb_build_object('name', 'Promo ' || (pm->a->>'name') || ' + ' || (pm->(bz->>'id')->>'name'), 'save', sv,
              'gift', case when jsonb_array_length(coalesce(cb->'gifts', '[]'::jsonb)) > 0
                then '1 a escoger: ' || (select string_agg(g.v, ' / ' order by g.n) from jsonb_array_elements_text(cb->'gifts') with ordinality g(v, n)) else '' end);
            best_need := jsonb_build_object(a, 1, bz->>'id', 1);
          end if;
        end loop;
      end loop;
    end if;
    exit when best is null;
    for e in select * from jsonb_each_text(best_need) loop
      lft := lft || jsonb_build_object(e.key, (lft->>e.key)::int - e.value::int);
    end loop;
    saved := saved + (best->>'save')::numeric; matches := matches || best;
  end loop;

  s_all := public.mqg_loose_sum(loose, pm); s_rest := public.mqg_loose_sum(lft, pm);
  lv_rest := public.mqg_smart_level(lft, pm, packs, cfg); lv_all := public.mqg_smart_level(loose, pm, packs, cfg);
  -- el 5 % de la 1ra compra solo cuenta en lo que no entró en una promo
  if jsonb_array_length(matches) > 0 and saved + lv_rest + pc * (s_rest - lv_rest) >= lv_all + pc * (s_all - lv_all) - 0.001 then
    return jsonb_build_object('off', saved + lv_rest, 'base', s_rest - lv_rest, 'level', lv_rest, 'matches', matches);
  end if;
  return jsonb_build_object('off', lv_all, 'base', s_all - lv_all, 'level', lv_all, 'matches', '[]'::jsonb);
end $$;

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

-- ---------- 2. ficha del cliente: ¿esta compra ya usó su giro? ----------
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
        select created_at, jsonb_build_object('id', id, 'date', data->'date', 'sede', sede, 'status', status, 'total', data->'total', 'stamp', data->'stamp', 'phone', phone, 'spinUsed', spin_used,
                 'items', (select jsonb_agg((i->>'qty') || '× ' || (i->>'name')) from jsonb_array_elements(data->'items') i)) as x
          from public.orders where phone = any (ph) and public.staff_sede(sede) order by created_at desc limit 20) h), '[]'::jsonb),
    'purchases', public.mqg_purchases_d(v_phone, v_dni),
    'rewards', coalesce((select jsonb_agg(data order by created_at, id) from public.rewards where phone = any (ph) and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- 3. reiniciar clientes (solo dueño) ----------
-- Guarda una copia antes de vaciar. La copia solo la usa "Deshacer el reinicio".
create table if not exists public.customer_backups (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  made_by text,
  restored_at timestamptz,
  data jsonb not null
);
alter table public.customer_backups enable row level security;
revoke all on public.customer_backups from anon, authenticated;

create or replace function public.admin_reset_customers(p_confirm text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare n_o int; n_r int; n_c int;
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede reiniciar los clientes'; end if;
  if coalesce(p_confirm, '') <> 'REINICIAR' then raise exception 'Escribe REINICIAR para confirmar'; end if;
  lock table public.orders, public.rewards, public.customers in share row exclusive mode;
  select count(*) into n_o from public.orders; select count(*) into n_r from public.rewards; select count(*) into n_c from public.customers;
  if n_o + n_r + n_c > 0 then
    insert into public.customer_backups (made_by, data) values ((select email from auth.users where id = auth.uid()), jsonb_build_object(
      'orders', coalesce((select jsonb_agg(data) from public.orders), '[]'::jsonb),
      'rewards', coalesce((select jsonb_agg(data) from public.rewards), '[]'::jsonb),
      'customers', coalesce((select jsonb_agg(jsonb_build_object('phone', phone, 'data', data)) from public.customers), '[]'::jsonb)));
    delete from public.rewards where true;
    delete from public.orders where true;
    delete from public.customers where true;
  end if;
  return jsonb_build_object('orders', n_o, 'rewards', n_r, 'customers', n_c);
end $$;

-- ¿hay un reinicio que se pueda deshacer?
create or replace function public.admin_last_reset()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede ver esto'; end if;
  return (select jsonb_build_object('id', id, 'date', created_at, 'orders', jsonb_array_length(data->'orders'))
            from public.customer_backups where restored_at is null order by id desc limit 1);
end $$;

create or replace function public.admin_undo_reset()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare b record; n int;
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede deshacer el reinicio'; end if;
  select * into b from public.customer_backups where restored_at is null order by id desc limit 1 for update;
  if not found then raise exception 'No hay ningún reinicio para deshacer'; end if;
  insert into public.orders (id, data) select x->>'id', x from jsonb_array_elements(b.data->'orders') x on conflict (id) do nothing;
  get diagnostics n = row_count;
  insert into public.rewards (id, data) select x->>'id', x from jsonb_array_elements(b.data->'rewards') x on conflict (id) do nothing;
  insert into public.customers (phone, data) select x->>'phone', x->'data' from jsonb_array_elements(b.data->'customers') x on conflict (phone) do nothing;
  update public.customer_backups set restored_at = now() where id = b.id;
  return jsonb_build_object('orders', n);
end $$;

revoke all on function public.mqg_loose_sum(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.mqg_smart_level(jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.mqg_smart(jsonb, jsonb, numeric) from public, anon, authenticated;
revoke all on function public.mqg_quote(jsonb, text, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_reset_customers(text) from public, anon;
revoke all on function public.admin_last_reset() from public, anon;
revoke all on function public.admin_undo_reset() from public, anon;
grant execute on function public.admin_reset_customers(text) to authenticated;
grant execute on function public.admin_last_reset() to authenticated;
grant execute on function public.admin_undo_reset() to authenticated;

-- activar (si ya cambiaste los montos en el panel, se respetan)
update public.catalog set data = jsonb_set(data, '{settings}', (data->'settings') || jsonb_build_object('v12', true,
    'smart', '{"on": true, "min": 180, "off": 30, "units": 2, "simMin": 120, "simOff": 20}'::jsonb || coalesce(data->'settings'->'smart', '{}'::jsonb))),
    updated_at = now()
 where id = 1;

select 'listo: descuento de S/ ' || (data->'settings'->'smart'->>'off') || ' desde S/ ' || (data->'settings'->'smart'->>'min') as estado from public.catalog where id = 1;
