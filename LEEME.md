# Suplementos MQG: sitio web

## Cómo abrirlo
- **Tienda:** abre `index.html` con doble clic (Chrome o Edge).
- **Panel:** abre `admin.html`. El PIN inicial es `mqg2026` y se cambia en *Configuración*.

## Qué completar antes de publicar
1. **Sedes** (Panel → Sedes): dirección, horario, número de WhatsApp, enlace de Google Maps y foto de portada de Moquegua y de Ilo. Ahora tienen datos provisionales (`51900000000`).
2. **Promociones y regalos:** los productos con promo o regalo son ejemplos. Ajústalos en *Productos y stock* y en *Packs y regalos*.
3. **Stock:** los números de stock son de ejemplo. Pon los reales de cada sede.
4. **Tamaños:** revisa los productos marcados como "Bolsa" o "Bolsa XL", que no tenían el peso legible en la foto.

## Cómo funciona
- **Pedidos:** el cliente arma su carrito y confirma. El pedido se guarda y se abre WhatsApp con el detalle hacia la sede elegida.
- **1ra compra web:** descuento automático (5 %) la primera vez que compra un celular.
- **Ruleta:** cada pedido habilita un solo giro (código de pedido + celular). El premio queda guardado y se aplica solo en la siguiente compra, una única vez.
- **Tarjeta MQG:** cada pedido no cancelado suma un sello. La 5ta compra tiene −10 % y la 10ma −15 %. Las ventas en tienda se registran en *Pedidos → + Venta en tienda* para que también sumen.
- **Sorteo:** se registra un celular por mes. En el panel puedes sortear el ganador y exportar a CSV.

## Importante para producción
Hoy los datos (pedidos, clientes, premios, sorteos y cambios del panel) se guardan **en el navegador** donde se usan. Funciona para una demostración o para una sola computadora. Para que todos los clientes y ambas sedes compartan la misma información, hay que conectar una base de datos en línea (por ejemplo Supabase o Firebase). Ese cambio se hace en `js/store.js`, en las funciones `load()` y `save()`, y el resto del sitio no cambia. El PIN del panel también debe pasar al servidor.

Mientras tanto, usa **Configuración → Descargar respaldo** con frecuencia.

## Archivos
- `index.html`, `css/styles.css`, `js/app.js`: tienda
- `admin.html`, `css/admin.css`, `js/admin.js`: panel
- `js/data.js`: catálogo inicial (101 productos de las 99 fotos)
- `js/store.js`: reglas de precios, ruleta, tarjeta, sorteo y guardado
- `img/productos/`: fotos (y `t/` miniaturas)
