-- =====================================================================
--  Suplementos MQG · promociones de diciembre 2026
--  Ejecuta este archivo DESPUÉS de 06_redondeo.sql (SQL Editor → Run).
--  Se puede volver a ejecutar: deja siempre lo mismo.
--
--  Qué cambia:
--   1. Quita los 8 packs de prueba y pone las 20 promos del
--      "Catálogo exclusivo con 20 promociones" (con su flyer).
--   2. Horario: lunes a sábado (Moquegua 10 a.m.–8 p.m., Ilo 10 a.m.–7 p.m.), domingo cerrado.
--   3. Instagram de cada sede (al elegir Ilo, el botón lleva al de Ilo).
--   4. Nota "agrega S/ 10 y llévate una barra o brownie".
--   5. Tamaño exacto (kg y servicios) de 11 productos según el catálogo
--      de diciembre, y el ISO Whey 90 de 3 kg a S/ 274. Solo cambia lo
--      que sigue igual que antes: si tú ya lo editaste en el panel, se respeta.
--  No toca: productos nuevos, stock, WhatsApp, dirección, delivery,
--  promos de proteína + quemador ni pedidos.
-- =====================================================================

update public.catalog set data =
  jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(data,
    '{packs}', '[{"id":"pk-d02","name":"Pack Volumen","tagline":"Aumenta tu masa muscular","items":["p60","p21","p15"],"regular":274,"price":239,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d02.jpg","active":true},{"id":"pk-d03","name":"Pack Fuerza y Recuperación","tagline":"Rendimiento + recuperación muscular","items":["p46","p61"],"regular":240,"price":200,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d03.jpg","active":true},{"id":"pk-d04","name":"Pack Volumen","tagline":"Fuerza y ganancia muscular","items":["p13","p51"],"regular":235,"price":199,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d04.jpg","active":true},{"id":"pk-d05","name":"Pack Volumen","tagline":"Ganancia muscular + fuerza","items":["p24","p17"],"regular":625,"price":589,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d05.jpg","active":true},{"id":"pk-d06","name":"Pack Volumen y Recuperación","tagline":"Masa + recuperación + fuerza","items":["p23","p34","p39"],"regular":425,"price":389,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d06.jpg","active":true},{"id":"pk-d07","name":"Pack Volumen y Fuerza","tagline":"Masa + fuerza + rendimiento","items":["p26","p79"],"regular":395,"price":359,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d07.jpg","active":true},{"id":"pk-d08","name":"Pack Masa y Creatina","tagline":"Crecimiento + fuerza + rendimiento","items":["p52","p49"],"regular":405,"price":369,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d08.jpg","active":true},{"id":"pk-d09","name":"Pack Whey Gold Pro y Creatina","tagline":"Proteína + fuerza + recuperación","items":["p62","p78"],"regular":291,"price":255,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d09.jpg","active":true},{"id":"pk-d10","name":"Pack Mass y Creatina","tagline":"Volumen + fuerza + recuperación","items":["p25","p41"],"regular":305,"price":269,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d10.jpg","active":true},{"id":"pk-d11","name":"Pack Pre-entreno Completo","tagline":"Energía + resistencia + enfoque","items":["p83","p33"],"regular":189,"price":154,"extras":["One Pre NOX · sobre 20 g"],"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d11.jpg","active":true},{"id":"pk-d12","name":"Pack Fuerza y Recuperación","tagline":"Proteína + fuerza + recuperación","items":["p73","p82"],"regular":355,"price":319,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d12.jpg","active":true},{"id":"pk-d13","name":"Pack Proteína y Fuerza","tagline":"Músculo + recuperación + rendimiento","items":["p66","p16"],"regular":224,"price":189,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d13.jpg","active":true},{"id":"pk-d14","name":"Pack Proteína y Recuperación","tagline":"Combo de fuerza, masa y recuperación","items":["p03","p31"],"regular":265,"price":229,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d14.jpg","active":true},{"id":"pk-d15","name":"Pack Volumen y Fuerza","tagline":"Masa + creatina","items":["p13","p59"],"regular":215,"price":179,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d15.jpg","active":true},{"id":"pk-d16","name":"Pack Volumen y Fuerza","tagline":"Masa + creatina","items":["p49","p54"],"regular":210,"price":175,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d16.jpg","active":true},{"id":"pk-d17","name":"Pack Proteína y Fuerza","tagline":"Whey + creatina","items":["p48","p58"],"regular":390,"price":349,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d17.jpg","active":true},{"id":"pk-d18","name":"Pack Proteína y Fuerza","tagline":"Whey + creatina","items":["p44","p71"],"regular":270,"price":235,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d18.jpg","active":true},{"id":"pk-d19","name":"Pack Proteína y Fuerza","tagline":"Whey + creatina + EAA","items":["p10","p69","p21"],"regular":385,"price":349,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d19.jpg","active":true},{"id":"pk-d20","name":"Pack Proteína y Fuerza","tagline":"Whey + creatina + BCAA/EAA","items":["p15","p62","p20"],"regular":361,"price":325,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d20.jpg","active":true},{"id":"pk-d21","name":"Pack Proteína y Fuerza","tagline":"Whey + creatina + Omega-3","items":["p04","p67","p99"],"regular":566,"price":529,"gift":"Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína","image":"img/promos/d21.jpg","active":true}]'::jsonb),
    '{sedes,moquegua,hours}', to_jsonb('Lun a Sáb 10:00 a.m. – 8:00 p.m. · Domingo cerrado'::text)),
    '{sedes,ilo,hours}', to_jsonb('Lun a Sáb 10:00 a.m. – 7:00 p.m. · Domingo cerrado'::text)),
    '{sedes,moquegua,instagram}', to_jsonb('https://www.instagram.com/suplementos_mqg__moquegua/'::text)),
    '{sedes,ilo,instagram}', to_jsonb('https://www.instagram.com/suplementos_mqg_ilo/'::text)),
    '{settings,packAddon}', to_jsonb('Agregando S/ 10 a tu compra te llevas una barra o brownie proteico (Warrior Raw, Warrior Crunch o Brownie MyProtein). Pídelo en Notas al hacer tu pedido.'::text)),
  updated_at = now()
where id = 1;

-- tamaños y precio del catálogo de diciembre (solo si no los cambiaste tú)
with m(id, old_detail, new_detail, old_price, new_price) as (values
  ('p71', 'Tarro · Chocolate', '1.1 kg · 37 serv. · Chocolate', 134, 134),
  ('p84', 'Bolsa XL · Vainilla', '5 kg · 167 serv. · Vainilla', 414, 414),
  ('p98', 'Bolsa · Vainilla', '3 kg · 100 serv. · Vainilla', 269, 274),
  ('p02', 'Bolsa · Vainilla', '3 kg · 100 serv. · Vainilla', 184, 184),
  ('p31', 'Bolsa', '3 kg · 37 serv.', 129, 129),
  ('p60', 'Tarro · Vainilla', '1.1 kg · 14 serv. · Vainilla', 69, 69),
  ('p74', 'Bolsa XL · Chocolate', '5 kg · 63 serv. · Chocolate', 179, 179),
  ('p77', 'Bolsa XL · Vainilla', '5 kg · 167 serv. · Vainilla', 284, 284),
  ('p50', 'Bolsa XL · Vainilla', '5 kg · 49 serv. · Vainilla', 164, 164),
  ('p51', 'Bolsa · Chocolate', '3 kg · 29 serv. · Chocolate', 114, 114),
  ('p55', '2 kg · Vainilla', '1 kg · 19 serv. · Vainilla', 94, 94)
)
update public.catalog c set data = jsonb_set(c.data, '{products}', (
  select jsonb_agg(
    case when m.id is null then x
      else x || jsonb_build_object(
        'detail', case when x->>'detail' = m.old_detail then m.new_detail else x->>'detail' end,
        'price', case when (x->>'price')::numeric = m.old_price then m.new_price else (x->>'price')::numeric end)
    end order by o)
  from jsonb_array_elements(c.data->'products') with ordinality as t(x, o)
  left join m on m.id = x->>'id')), updated_at = now()
where c.id = 1;

-- revisa: debe decir 20 promos y los horarios nuevos
select jsonb_array_length(data->'packs') as promos,
       data #>> '{sedes,moquegua,hours}' as horario_moquegua,
       data #>> '{sedes,ilo,hours}' as horario_ilo,
       data #>> '{sedes,ilo,instagram}' as instagram_ilo
from public.catalog where id = 1;
