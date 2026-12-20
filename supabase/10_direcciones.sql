-- =====================================================================
--  Suplementos MQG · direcciones de las sedes
--  Ejecuta este archivo DESPUÉS de 09_combos_navidad.sql (SQL Editor → Run).
--  Se puede volver a ejecutar: deja siempre lo mismo.
--
--  Qué cambia: la dirección de Moquegua e Ilo (sale en la tienda, en
--  "Sedes", y en los catálogos). El enlace "Cómo llegar" de Google Maps
--  se cambia solo si todavía es el de ejemplo: si ya pusiste el tuyo en
--  el panel, se respeta.
--  No toca: horarios, WhatsApp, delivery, productos, promos ni pedidos.
-- =====================================================================

update public.catalog set data =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(data,
    '{sedes,moquegua,address}', to_jsonb('Calle Libertad con Turque Podesta, metros más arriba de la UNAM, a espaldas de la Posta Central'::text)),
    '{sedes,ilo,address}', to_jsonb('Av. Miramar, dentro de las galerías del Malecón Costero, al lado de EsSalud y frente al Parque del Niño'::text)),
    '{sedes,moquegua,maps}', case when coalesce(data #>> '{sedes,moquegua,maps}', '') in ('', 'https://maps.google.com/?q=Moquegua+Peru')
      then to_jsonb('https://www.google.com/maps/search/?api=1&query=Calle+Libertad+Moquegua+Peru'::text) else data #> '{sedes,moquegua,maps}' end),
    '{sedes,ilo,maps}', case when coalesce(data #>> '{sedes,ilo,maps}', '') in ('', 'https://maps.google.com/?q=Ilo+Peru')
      then to_jsonb('https://www.google.com/maps/search/?api=1&query=Parque+del+Ni%C3%B1o+Malec%C3%B3n+Costero+Ilo+Peru'::text) else data #> '{sedes,ilo,maps}' end),
  updated_at = now()
where id = 1;

select data #>> '{sedes,moquegua,address}' as direccion_moquegua, data #>> '{sedes,ilo,address}' as direccion_ilo from public.catalog where id = 1;
