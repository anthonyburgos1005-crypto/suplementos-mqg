-- =====================================================================
--  Suplementos MQG · horario de atención de cada sede
--  Ejecuta este archivo en SQL Editor → Run. Se puede repetir.
--  Moquegua: lunes a sábado 10 a.m. – 8 p.m. · domingo cerrado
--  Ilo:      lunes a sábado 10 a.m. – 7 p.m. · domingo cerrado
--  (Después puedes cambiarlo tú mismo en Panel → Sedes → Horario.)
-- =====================================================================

update public.catalog set data =
  jsonb_set(jsonb_set(data,
    '{sedes,moquegua,hours}', to_jsonb('Lun a Sáb 10:00 a.m. – 8:00 p.m. · Domingo cerrado'::text)),
    '{sedes,ilo,hours}', to_jsonb('Lun a Sáb 10:00 a.m. – 7:00 p.m. · Domingo cerrado'::text)),
  updated_at = now()
where id = 1;

select data #>> '{sedes,moquegua,hours}' as horario_moquegua,
       data #>> '{sedes,ilo,hours}' as horario_ilo
from public.catalog where id = 1;
