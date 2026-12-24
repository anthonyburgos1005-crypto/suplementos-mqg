-- =====================================================================
--  Suplementos MQG · promos con fecha de inicio y fin
--  Ejecuta este archivo DESPUÉS de 12_descuentos_clientes.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  Qué hace: si una promo tiene fecha (Panel → Promos y flyers → Poner fechas),
--  nadie puede pedirla antes de que empiece ni después de que termine,
--  y tampoco cuenta para "Armaste una promo". Usa la hora de Perú.
--  Las promos sin fecha siguen igual que siempre.
--  No toca: productos, precios, promos, flyers, clientes, pedidos ni stock.
--  Si algún día vuelves a ejecutar el 12, ejecuta después el 13.
-- =====================================================================

create or replace function public.mqg_live_packs(packs jsonb) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb)
    from jsonb_array_elements(coalesce(packs, '[]'::jsonb)) with ordinality x(v, n),
         (select to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD') as hoy) t
   where coalesce(nullif(x.v->>'from', ''), '0000') <= t.hoy and coalesce(nullif(x.v->>'to', ''), '9999') >= t.hoy;
$$;

-- total del pedido (igual que en el archivo 12, pero solo con las promos en fecha)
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

revoke all on function public.mqg_live_packs(jsonb) from public, anon, authenticated;
revoke all on function public.mqg_quote(jsonb, text, text, text, text) from public, anon, authenticated;

update public.catalog set data = jsonb_set(data, '{settings,v13}', 'true'::jsonb), updated_at = now() where id = 1;

select 'listo: fechas de promos ACTIVADAS' as estado, jsonb_array_length(data->'packs') as promos from public.catalog where id = 1;
