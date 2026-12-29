# Suplementos MQG: sitio web

- **Tienda:** https://anthonyburgos1005-crypto.github.io/suplementos-mqg/
- **Panel:** https://anthonyburgos1005-crypto.github.io/suplementos-mqg/admin.html
- **Pedidos por WhatsApp:** +51 916 927 604 (se cambia en *Panel → Sedes*)

## Dos modos
- **Demo** (si `js/config.js` está vacío): todo se guarda en el navegador de cada persona. El panel entra con PIN (`mqg2026`).
- **En línea** (con Supabase): catálogo, stock, pedidos, premios, tarjeta y sorteo se comparten entre todos los clientes y ambas sedes. El panel entra con correo y contraseña. Los precios y descuentos se vuelven a calcular en el servidor, así que nadie puede cambiar el precio desde su navegador.

## Conectar Supabase (una sola vez)
1. **Crear el proyecto:** en supabase.com crea un proyecto (región São Paulo). Guarda tú la contraseña de la base; no se usa en la web.
2. **Crear las tablas:** *SQL Editor → New query*, pega todo `supabase/01_estructura.sql` y presiona **Run**. Debe decir *Success*. Luego, en otra *New query*, haz lo mismo con `supabase/02_roles.sql` (niveles Dueño y Vendedor) después con `supabase/03_permisos.sql` (permisos de las tablas) luego con `supabase/04_fidelidad.sql` (sellos, ficha de clientes y ruleta) luego con `supabase/05_promos_dni.sql` (promos proteína + quemador, DNI y ruleta de la tienda) luego con `supabase/06_redondeo.sql` (precios de las promos terminados en 9.90) luego con `supabase/07_promos_diciembre.sql` (las 20 promos de diciembre con su flyer, horarios e Instagram de cada sede) luego `supabase/08_horarios.sql` (horario con días: domingo cerrado) y `supabase/09_combos_navidad.sql` (114 combos Navidad Fitness: Combo 1 y Combo 2 con creatina a escoger, y combos con 3 regalos; agrega la creatina BPI) , `supabase/10_direcciones.sql` (dirección de cada sede) y `supabase/11_stock_libre.sql` (vender sin control de stock hasta cargar el stock real; se cambia en Panel → Configuración → Control de stock) y `supabase/12_descuentos_clientes.sql` (descuento por juntar productos y reiniciar clientes con copia para deshacer; ejecutarlo no borra nada) y `supabase/13_fechas_promos.sql` (promos con fecha de inicio y fin; si repites el 12, ejecuta después el 13) y `supabase/14_ventas_premios.sql` (venta en tienda con productos y stock, DNI en la web y control de premios; si repites 02, 04, 05, 12 o 13, ejecuta después el 14) y `supabase/15_caja.sql` (la Caja cuenta cada pedido de la web el día en que se pagó). Si vuelves a ejecutar 01, 02 o 04, ejecuta 05 y 06 otra vez al final. Ojo: 07 reemplaza todos los packs por las 20 promos; no lo vuelvas a ejecutar si ya cambiaste packs en el panel.
3. **Crear tu usuario de admin:** *Authentication → Users → Add user → Create new user*, con tu correo y una contraseña, y marca **Auto Confirm User**.
4. **Hacerte Dueño:** en *SQL Editor* ejecuta (con tu correo):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'TU_CORREO@gmail.com'
   on conflict do nothing;
   ```
5. **Cerrar registros nuevos:** *Authentication → Sign In / Providers → Allow new users to sign up* → desactivado.
6. **Conectar la web:** en *Project Settings → API* copia **Project URL** y la clave **anon / publishable** en `js/config.js`. Nunca uses la clave `service_role` / `secret`.
7. **Cargar el catálogo:** entra al panel con tu correo y presiona **Cargar catálogo inicial**.

## Niveles de acceso (Panel → Equipo)
- **Dueño:** control total (precios, promos, packs, ruleta, descuentos, sedes, sorteos, clientes, respaldo y equipo).
- **Vendedor:** solo su sede (Moquegua, Ilo o ambas). Ve y cambia el estado de los pedidos de su sede, registra ventas en tienda, actualiza el stock de su sede, consulta la tarjeta de un cliente por celular y canjea premios. No ve precios editables, ni la lista de clientes, ni el sorteo, ni el equipo.
- **Agregar a un trabajador:** créale su usuario en Supabase (*Authentication → Users → Add user*, con Auto Confirm User). Luego en *Panel → Equipo* escribe su correo, elige **Vendedor** y su sede. Desde ahí también se le quita el acceso.
- Las reglas las aplica la base de datos, no solo el panel.

## Qué completar
1. **Sedes** (Panel → Sedes): dirección, horario, Google Maps y portada de Moquegua e Ilo.
2. **Promociones y regalos:** son ejemplos. Ajústalos en *Productos y stock* y en *Packs y regalos* (ahí también eliges qué promos salen grandes: Destacada, etiqueta y color).
3. **Stock:** pon los números reales de cada sede.
4. **Tamaños:** revisa los productos marcados como "Bolsa" o "Bolsa XL".

## Cómo funciona
- **Pedidos:** el cliente arma su carrito, toca **Pedir por WhatsApp**, completa sus datos y se abre WhatsApp con el detalle (productos, regalos, descuentos, delivery, total y ahorro) listo para enviar.
- **1ra compra web:** −5 % automático la primera vez que compra un celular (o DNI), solo sobre productos por unidad.
- **Promos de verano** (Packs y regalos → Promos de verano): cada proteína marcada sale con selector de quemador y de regalo. Precio = proteína + quemador − descuento del quemador (S/ 30, X-B S/ 15), llevado al precio terminado en 9.90 más cercano: 299 + 139 − 30 = 408 → S/ 409.90.
- **DNI** (opcional al pedir y en venta en tienda): junta sellos y compras de varios celulares. Los premios de la ruleta siguen atados al celular.
- **Pagado:** el estado interno `entregado` se muestra como **pagado**. Recién ahí se gana sello y giro.
- **Ruleta:** cada pedido **pagado** habilita un solo giro (código de pedido + celular). “Perdiste” gasta el giro; “Vuelve a intentarlo” da otro (máximo 3 por pedido). El premio se aplica solo en la siguiente compra, una única vez.
- **Tarjeta MQG:** suma un sello cada compra **pagada** desde S/ 50 (se cambia en *Configuración*). 5ta compra −10 %, 10ma −15 %. Las ventas en tienda se registran en *Pedidos → + Venta en tienda*.
- **Sorteo:** un celular por mes. En el panel se sortea el ganador y se exporta a CSV.
- **Cancelar un pedido** devuelve el stock y el premio usado, y anula el premio que ganó con ese pedido si todavía no lo usó.
- **Ficha del cliente** (Clientes → Ficha): cumpleaños, objetivo, notas, permiso para escribirle, historial y cambio de número (solo dueño).
- **Decoración de temporada** (Configuración): automática, Verano del 1 de diciembre al 31 de marzo (la Navidad solo si eliges “Navidad siempre”). Para verla en otra fecha: `?tema=navidad` o `?tema=verano` al final de la dirección.

## Archivos
- `index.html`, `css/styles.css`, `js/app.js`: tienda
- `admin.html`, `css/admin.css`, `js/admin.js`: panel
- `js/config.js`: conexión con Supabase
- `js/data.js`: catálogo inicial (101 productos de las 99 fotos)
- `js/store.js`: reglas de precios, ruleta, tarjeta, sorteo y guardado
- `css/navidad.css`, `css/verano.css`, `js/navidad.js`: decoración de Navidad y de Verano
- `imprimir.html`, `css/imprimir.css`, `js/imprimir.js`: listas de precios para imprimir o guardar en PDF (`?tipo=productos` o `?tipo=promos`)
- `catalogo.html`, `css/catalogo.css`, `js/catalogo.js`: catálogos con fotos para compartir en PDF (`?tipo=promos`, `?tipo=productos` o `?tipo=todo`, y `&sede=moquegua` o `&sede=ilo`)
- Al entrar por primera vez la tienda pregunta la sede (Moquegua o Ilo). Enlace directo sin pregunta: `?sede=ilo` o `?sede=moquegua`
- `supabase/`: tablas, seguridad y funciones del servidor (01 a 06, en orden)
- `img/productos/`: fotos (y `t/` miniaturas)
