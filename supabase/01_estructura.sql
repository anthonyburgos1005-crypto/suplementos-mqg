-- =====================================================================
--  Suplementos MQG · estructura de la base de datos (Supabase)
--  Cómo usarlo: Supabase → SQL Editor → New query → pega TODO este
--  archivo → Run. Se puede volver a ejecutar sin perder datos.
-- =====================================================================

-- ---------- tablas ----------
create table if not exists public.catalog (
  id int primary key default 1 check (id = 1),
  data jsonb not null,                      -- productos, packs, sedes, ruleta, configuración
  updated_at timestamptz not null default now()
);

create table if not exists public.stock (
  product_id text not null,
  sede text not null,
  qty int not null default 0 check (qty >= 0),
  primary key (product_id, sede)
);

create table if not exists public.orders (
  id text primary key,
  created_at timestamptz not null default now(),
  phone text not null default '',
  status text not null default 'pendiente',
  spin_used boolean not null default false,
  data jsonb not null
);
create index if not exists orders_phone_idx on public.orders (phone);

create table if not exists public.rewards (
  id text primary key,
  created_at timestamptz not null default now(),
  phone text not null default '',
  status text not null default 'pendiente',
  data jsonb not null
);
create index if not exists rewards_phone_idx on public.rewards (phone);

create table if not exists public.raffle (
  id text primary key,
  created_at timestamptz not null default now(),
  month text not null default '',
  phone text not null default '',
  data jsonb not null,
  unique (month, phone)
);

create table if not exists public.winners (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

create table if not exists public.admins (
  user_id uuid primary key
);

-- ---------- columnas derivadas del JSON (las mantiene la base) ----------
create or replace function public.mqg_sync_cols() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'orders' then
    new.phone := coalesce(new.data->'customer'->>'phone', '');
    new.status := coalesce(new.data->>'status', 'pendiente');
    new.spin_used := coalesce((new.data->>'spinUsed')::boolean, false);
    if new.data ? 'date' then new.created_at := (new.data->>'date')::timestamptz; end if;
  elsif tg_table_name = 'rewards' then
    new.phone := coalesce(new.data->>'phone', '');
    new.status := coalesce(new.data->>'status', 'pendiente');
    if new.data ? 'createdAt' then new.created_at := (new.data->>'createdAt')::timestamptz; end if;
  elsif tg_table_name = 'raffle' then
    new.phone := coalesce(new.data->>'phone', '');
    new.month := coalesce(new.data->>'month', '');
    if new.data ? 'date' then new.created_at := (new.data->>'date')::timestamptz; end if;
  end if;
  return new;
end $$;

drop trigger if exists orders_sync on public.orders;
create trigger orders_sync before insert or update on public.orders for each row execute function public.mqg_sync_cols();
drop trigger if exists rewards_sync on public.rewards;
create trigger rewards_sync before insert or update on public.rewards for each row execute function public.mqg_sync_cols();
drop trigger if exists raffle_sync on public.raffle;
create trigger raffle_sync before insert or update on public.raffle for each row execute function public.mqg_sync_cols();

-- ---------- quién es administrador ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- seguridad por filas ----------
alter table public.catalog enable row level security;
alter table public.stock   enable row level security;
alter table public.orders  enable row level security;
alter table public.rewards enable row level security;
alter table public.raffle  enable row level security;
alter table public.winners enable row level security;
alter table public.admins  enable row level security;

-- el catálogo y el stock los ve cualquiera; solo el admin los cambia
drop policy if exists "catalogo publico" on public.catalog;
create policy "catalogo publico" on public.catalog for select to anon, authenticated using (true);
drop policy if exists "catalogo admin" on public.catalog;
create policy "catalogo admin" on public.catalog for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "stock publico" on public.stock;
create policy "stock publico" on public.stock for select to anon, authenticated using (true);
drop policy if exists "stock admin" on public.stock;
create policy "stock admin" on public.stock for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- pedidos, premios, sorteo y ganadores: solo el admin (los clientes usan las funciones de abajo)
drop policy if exists "pedidos admin" on public.orders;
create policy "pedidos admin" on public.orders for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "premios admin" on public.rewards;
create policy "premios admin" on public.rewards for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "sorteo admin" on public.raffle;
create policy "sorteo admin" on public.raffle for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "ganadores admin" on public.winners;
create policy "ganadores admin" on public.winners for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin se ve a si mismo" on public.admins;
create policy "admin se ve a si mismo" on public.admins for select to authenticated using (user_id = auth.uid());

-- ---------- utilidades ----------
create or replace function public.mqg_phone(p text) returns text
language sql immutable set search_path = public as $$
  select case when length(d) = 11 and left(d, 2) = '51' then substr(d, 3) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;

create or replace function public.mqg_code(n int) returns text
language sql volatile set search_path = public as $$
  select upper(substr(md5(random()::text || clock_timestamp()::text), 1, n));
$$;

-- ---------- precio del carrito (misma lógica que la página) ----------
create or replace function public.mqg_quote(p_cart jsonb, p_sede text, p_mode text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb; st jsonb; c jsonb; p jsonb; pk jsonb; z jsonb;
  q int; u numeric; reg numeric; pct numeric;
  lines jsonb := '[]'; gifts jsonb := '[]'; discounts jsonb := '[]';
  regular numeric := 0; subtotal numeric := 0; disc numeric := 0;
  n_prev int; pos int; rw record; reward_id text := null;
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
  pct := 0;
  if n_prev = 0 and coalesce((st->>'firstPct')::numeric, 0) > 0 then
    pct := (st->>'firstPct')::numeric;
    discounts := discounts || jsonb_build_object('label', '1ra compra web −' || pct || '%', 'amount', round(subtotal * pct / 100, 2));
  elsif n_prev > 0 then
    pos := (n_prev % 10) + 1;
    if pos = 5 then pct := coalesce((st->>'loyalty5')::numeric, 0);
    elsif pos = 10 then pct := coalesce((st->>'loyalty10')::numeric, 0); end if;
    if pct > 0 then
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
    'reward', reward_id, 'purchaseNumber', n_prev + 1);
end $$;

-- ---------- hacer un pedido (lo usa la tienda) ----------
create or replace function public.place_order(p_cart jsonb, p_info jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text; v_name text; v_sede text; v_mode text; v_pay text;
  cat jsonb; c jsonb; l jsonb; q jsonb; o jsonb; v_id text; pid text; v_qty int; pname text; recent int;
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
    'status', 'pendiente', 'spinUsed', false, 'rewardUsed', q->'reward', 'purchaseNumber', q->'purchaseNumber');
  insert into public.orders (id, data) values (v_id, o);
  return o;
end $$;

-- ---------- datos del cliente para la tarjeta y los premios ----------
create or replace function public.get_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone);
begin
  if v_phone !~ '^9[0-9]{8}$' then return jsonb_build_object('purchases', 0, 'rewards', '[]'::jsonb); end if;
  return jsonb_build_object(
    'purchases', (select count(*) from public.orders where phone = v_phone and status <> 'cancelado'),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', data->'code', 'prize', data->'prize',
                  'status', status, 'createdAt', data->'createdAt', 'phone', phone) order by created_at, id)
                from public.rewards where phone = v_phone and status = 'pendiente'), '[]'::jsonb));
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

-- ---------- sorteo mensual ----------
create or replace function public.raffle_join(p_entry jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.mqg_phone(p_entry->>'phone');
  v_nom text := btrim(coalesce(p_entry->>'nombre', ''));
  v_ape text := btrim(coalesce(p_entry->>'apellido', ''));
  v_sede text := coalesce(p_entry->>'sede', '');
  cat jsonb; v_month text; e jsonb; v_id text;
begin
  if v_phone !~ '^9[0-9]{8}$' then return jsonb_build_object('ok', false, 'msg', 'Escribe un celular válido de 9 dígitos.'); end if;
  if length(v_nom) < 1 or length(v_nom) > 40 or length(v_ape) < 1 or length(v_ape) > 40 then
    return jsonb_build_object('ok', false, 'msg', 'Escribe tu nombre y apellido.');
  end if;
  select data into cat from public.catalog where id = 1;
  if cat is null then return jsonb_build_object('ok', false, 'msg', 'El sorteo aún no está activo.'); end if;
  if cat->'sedes'->v_sede is null then return jsonb_build_object('ok', false, 'msg', 'Elige una sede.'); end if;
  v_month := coalesce(cat->'settings'->>'raffleMonth', to_char(now(), 'YYYY-MM'));
  v_id := 'S' || public.mqg_code(8);
  e := jsonb_build_object('id', v_id, 'nombre', v_nom, 'apellido', v_ape, 'phone', v_phone, 'sede', v_sede, 'month', v_month, 'date', now());
  begin
    insert into public.raffle (id, data) values (v_id, e);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'msg', 'Este celular ya está participando en el sorteo de este mes. ¡Suerte!');
  end;
  return jsonb_build_object('ok', true, 'entry', e);
end $$;

-- ---------- cambiar estado de un pedido (solo admin) ----------
create or replace function public.admin_set_status(p_id text, p_status text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare o record; it jsonb; pid text; ids jsonb; cat jsonb;
begin
  if not public.is_admin() then raise exception 'Solo el administrador puede hacer esto'; end if;
  if p_status not in ('pendiente', 'confirmado', 'listo', 'entregado', 'cancelado') then raise exception 'Estado no válido'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if o.status = 'cancelado' and p_status <> 'cancelado' then
    raise exception 'Un pedido cancelado no se puede reactivar: registra uno nuevo.';
  end if;
  if p_status = 'cancelado' and o.status <> 'cancelado' then
    select data into cat from public.catalog where id = 1;
    for it in select * from jsonb_array_elements(o.data->'items') loop
      ids := coalesce(it->'items',
        case when it->>'kind' = 'pack'
          then (select x->'items' from jsonb_array_elements(cat->'packs') x where x->>'id' = it->>'id' limit 1)
          else jsonb_build_array(it->>'id') end, '[]'::jsonb);
      for pid in select jsonb_array_elements_text(ids) loop
        insert into public.stock (product_id, sede, qty) values (pid, o.data->>'sede', (it->>'qty')::int)
          on conflict (product_id, sede) do update set qty = public.stock.qty + excluded.qty;
      end loop;
    end loop;
    if coalesce(o.data->>'rewardUsed', '') <> '' then
      update public.rewards set data = (data - 'redeemedOrder' - 'redeemedAt') || '{"status": "pendiente"}'::jsonb
       where id = o.data->>'rewardUsed';
    end if;
  end if;
  update public.orders set data = data || jsonb_build_object('status', p_status) where id = p_id;
  return (select data from public.orders where id = p_id);
end $$;

-- ---------- permisos de las funciones ----------
revoke all on function public.mqg_quote(jsonb, text, text, text) from public, anon, authenticated;
revoke all on function public.mqg_code(int) from public, anon, authenticated;
revoke all on function public.admin_set_status(text, text) from public, anon;
grant execute on function public.admin_set_status(text, text) to authenticated;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;
grant execute on function public.get_customer(text) to anon, authenticated;
grant execute on function public.spin(text, text, boolean) to anon, authenticated;
grant execute on function public.raffle_join(jsonb) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- imágenes que sube el panel ----------
insert into storage.buckets (id, name, public) values ('imagenes', 'imagenes', true)
  on conflict (id) do update set public = true;
drop policy if exists "mqg imagenes subir" on storage.objects;
create policy "mqg imagenes subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'imagenes' and public.is_admin());
drop policy if exists "mqg imagenes cambiar" on storage.objects;
create policy "mqg imagenes cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'imagenes' and public.is_admin());
drop policy if exists "mqg imagenes borrar" on storage.objects;
create policy "mqg imagenes borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'imagenes' and public.is_admin());
