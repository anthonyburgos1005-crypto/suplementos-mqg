-- =====================================================================
--  Suplementos MQG · niveles de acceso: Dueño y Vendedor
--  Ejecuta este archivo DESPUÉS de 01_estructura.sql (SQL Editor → Run).
--  Se puede volver a ejecutar sin perder datos.
--
--  · Dueño (dueno): control total.
--  · Vendedor (vendedor): pedidos y stock de SU sede, ventas en tienda,
--    consultar la tarjeta de un cliente y canjear premios. Nada más.
-- =====================================================================

-- ---------- equipo ----------
alter table public.admins add column if not exists role text not null default 'dueno';
alter table public.admins add column if not exists sedes text[] not null default '{}';   -- vacío = todas las sedes
alter table public.admins add column if not exists created_at timestamptz not null default now();
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('dueno', 'vendedor'));

-- sede del pedido como columna (para filtrar por sede)
alter table public.orders add column if not exists sede text not null default '';
create index if not exists orders_sede_idx on public.orders (sede);

create or replace function public.mqg_sync_cols() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'orders' then
    new.phone := coalesce(new.data->'customer'->>'phone', '');
    new.status := coalesce(new.data->>'status', 'pendiente');
    new.spin_used := coalesce((new.data->>'spinUsed')::boolean, false);
    new.sede := coalesce(new.data->>'sede', '');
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
update public.orders set data = data where sede = '';

-- ---------- quién es quién ----------
-- is_admin() = dueño (todas las reglas de "control total" de 01 la usan)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'dueno');
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
-- ¿puede trabajar con esta sede?
create or replace function public.staff_sede(p_sede text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins
                  where user_id = auth.uid()
                    and (role = 'dueno' or cardinality(sedes) = 0 or p_sede = any (sedes)));
$$;
create or replace function public.my_role() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('role', a.role, 'sedes', to_jsonb(a.sedes), 'email', u.email)
    from public.admins a left join auth.users u on u.id = a.user_id
   where a.user_id = auth.uid();
$$;

-- ---------- reglas por fila para el vendedor ----------
drop policy if exists "pedidos vendedor" on public.orders;
create policy "pedidos vendedor" on public.orders for select to authenticated using (public.staff_sede(sede));

drop policy if exists "stock vendedor cambia" on public.stock;
create policy "stock vendedor cambia" on public.stock for update to authenticated
  using (public.staff_sede(sede)) with check (public.staff_sede(sede));
drop policy if exists "stock vendedor agrega" on public.stock;
create policy "stock vendedor agrega" on public.stock for insert to authenticated
  with check (public.staff_sede(sede));

drop policy if exists "equipo dueno" on public.admins;
create policy "equipo dueno" on public.admins for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- estado de pedidos: dueño o vendedor de esa sede ----------
create or replace function public.admin_set_status(p_id text, p_status text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare o record; it jsonb; pid text; ids jsonb; cat jsonb;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  if p_status not in ('pendiente', 'confirmado', 'listo', 'entregado', 'cancelado') then raise exception 'Estado no válido'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if not public.staff_sede(o.sede) then raise exception 'Este pedido es de otra sede'; end if;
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
      update public.rewards set data = (data - 'redeemedOrder' - 'redeemedAt') || '{"status": "pendiente"}'::jsonb
       where id = o.data->>'rewardUsed';
    end if;
  end if;
  update public.orders set data = data || jsonb_build_object('status', p_status, 'updatedBy', (select email from auth.users where id = auth.uid()))
   where id = p_id;
  return (select data from public.orders where id = p_id);
end $$;

-- ---------- venta en tienda ----------
create or replace function public.store_sale(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p->>'phone'); v_name text := btrim(coalesce(p->>'name', ''));
        v_sede text := coalesce(p->>'sede', ''); v_total numeric; v_id text; n_prev int; o jsonb; cat jsonb;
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
    'total', v_total, 'savings', 0, 'status', 'entregado', 'spinUsed', false, 'rewardUsed', null, 'purchaseNumber', n_prev + 1,
    'createdBy', (select email from auth.users where id = auth.uid()));
  insert into public.orders (id, data) values (v_id, o);
  return o;
end $$;

-- ---------- consultar un cliente por celular ----------
create or replace function public.staff_customer(p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_phone text := public.mqg_phone(p_phone);
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  return jsonb_build_object(
    'phone', v_phone,
    'name', (select data->'customer'->>'name' from public.orders where phone = v_phone order by created_at desc limit 1),
    'purchases', (select count(*) from public.orders where phone = v_phone and status <> 'cancelado'),
    'rewards', coalesce((select jsonb_agg(data order by created_at, id) from public.rewards where phone = v_phone and status = 'pendiente'), '[]'::jsonb));
end $$;

-- ---------- canjear un premio en tienda ----------
create or replace function public.staff_redeem(p_id text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_staff() then raise exception 'Solo el equipo de la tienda puede hacer esto'; end if;
  update public.rewards
     set data = data || jsonb_build_object('status', 'canjeado', 'redeemedAt', now(), 'redeemedOrder', 'tienda',
                                           'redeemedBy', (select email from auth.users where id = auth.uid()))
   where id = p_id and status = 'pendiente'
  returning data into r;
  if r is null then raise exception 'Ese premio ya fue canjeado o no existe'; end if;
  return r;
end $$;

-- ---------- administrar el equipo (solo dueño) ----------
create or replace function public.team_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede ver el equipo'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email, 'role', a.role, 'sedes', to_jsonb(a.sedes),
                                     'me', a.user_id = auth.uid(), 'last_sign_in', u.last_sign_in_at) order by a.role, u.email)
                     from public.admins a left join auth.users u on u.id = a.user_id), '[]'::jsonb);
end $$;

create or replace function public.team_set(p_email text, p_role text, p_sedes text[])
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_user uuid; owners int;
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede cambiar el equipo'; end if;
  if p_role not in ('dueno', 'vendedor') then raise exception 'Nivel no válido'; end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_user is null then
    raise exception 'No existe un usuario con ese correo. Primero créalo en Supabase → Authentication → Users → Add user.';
  end if;
  if p_role = 'vendedor' then
    select count(*) into owners from public.admins where role = 'dueno' and user_id <> v_user;
    if owners = 0 then raise exception 'Debe quedar al menos un dueño'; end if;
  end if;
  insert into public.admins (user_id, role, sedes) values (v_user, p_role, coalesce(p_sedes, '{}'))
    on conflict (user_id) do update set role = excluded.role, sedes = excluded.sedes;
  return public.team_list();
end $$;

create or replace function public.team_remove(p_user uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el dueño puede cambiar el equipo'; end if;
  if p_user = auth.uid() then raise exception 'No puedes quitarte a ti mismo'; end if;
  delete from public.admins where user_id = p_user;
  return public.team_list();
end $$;

-- ---------- permisos de las funciones ----------
revoke all on function public.store_sale(jsonb) from public, anon;
revoke all on function public.staff_customer(text) from public, anon;
revoke all on function public.staff_redeem(text) from public, anon;
revoke all on function public.team_list() from public, anon;
revoke all on function public.team_set(text, text, text[]) from public, anon;
revoke all on function public.team_remove(uuid) from public, anon;
revoke all on function public.admin_set_status(text, text) from public, anon;
grant execute on function public.store_sale(jsonb) to authenticated;
grant execute on function public.staff_customer(text) to authenticated;
grant execute on function public.staff_redeem(text) to authenticated;
grant execute on function public.team_list() to authenticated;
grant execute on function public.team_set(text, text, text[]) to authenticated;
grant execute on function public.team_remove(uuid) to authenticated;
grant execute on function public.admin_set_status(text, text) to authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.staff_sede(text) to anon, authenticated;
grant execute on function public.my_role() to authenticated;
