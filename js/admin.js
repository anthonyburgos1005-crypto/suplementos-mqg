/* Suplementos MQG — panel administrativo */
(function () {
  const M = window.MQG;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = M.money;
  const db = () => M.db;
  const SEDES = ['moquegua', 'ilo'];
  const sedeName = (k) => (db().sedes[k] ? db().sedes[k].name : k);
  const catName = (id) => (M.CATS.find((c) => c.id === id) || {}).name || id;
  const fmtDate = (iso) => { const d = new Date(iso); return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); };
  const STATUS = { pendiente: 'pill--warn', confirmado: 'pill--blue', entregado: 'pill--ok', cancelado: 'pill--bad' };
  // "entregado" se muestra como "pagado": recién ahí el cliente gana su sello y su giro
  const stl = (s) => ({ entregado: 'pagado' }[s] || s);
  const stOpts = (cur) => Object.keys(STATUS).map((s) => '<option value="' + s + '"' + (cur === s ? ' selected' : '') + '>' + stl(s) + '</option>').join('');

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const GOALS = { volumen: 'Ganar volumen', definicion: 'Definir', energia: 'Más energía', salud: 'Salud' };
  const bdayText = (b) => (b ? Number(b.slice(3)) + ' de ' + MESES[Number(b.slice(0, 2)) - 1] : '');
  const wa = (phone, text) => 'https://wa.me/51' + phone + (text ? '?text=' + encodeURIComponent(text) : '');
  const SHOP = location.href.replace(/admin\.html.*$/, '');
  const stampsHTML = (n) => { const done = n > 0 && n % 10 === 0 ? 10 : n % 10; return '<span class="mini-stamps">' + Array.from({ length: 10 }, (_, i) => '<i class="' + (i < done ? 'on' : '') + (i === 4 || i === 9 ? ' r' : '') + '"></i>').join('') + '</span>'; };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); }
  function openModal(html) { $('#modalBox').innerHTML = '<button class="x" data-close aria-label="Cerrar">✕</button>' + html; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; }
  $('#modal').addEventListener('click', (e) => { if ((e.target.id === 'modal' && !$('#isCart .sline')) || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- acceso ----------
  // en línea: correo y contraseña de Supabase · demo: PIN
  $$(M.online ? '[data-local]' : '[data-online]').forEach((el) => { el.hidden = true; });
  $$(M.online ? '[data-online] input' : '[data-local] input').forEach((el) => { el.required = true; });
  // pestañas según el nivel: el vendedor solo ve Pedidos, Caja, Premios, Stock y Clientes
  const STAFF_TABS = ['pedidos', 'caja', 'premios', 'productos', 'clientes'];
  const allowed = (t) => !!views[t] && (M.isOwner() || STAFF_TABS.includes(t));
  function enter() {
    $('#login').hidden = true; $('#app').hidden = false;
    const owner = M.isOwner();
    $$('#tabs [data-tab]').forEach((b) => { b.hidden = !allowed(b.dataset.tab); });
    const pb = $('#tabs [data-tab="productos"]'); if (pb) pb.textContent = owner ? 'Productos y stock' : 'Stock';
    const cb = $('#tabs [data-tab="clientes"]'); if (cb) cb.textContent = owner ? 'Clientes y fidelización' : 'Consultar cliente';
    const who = M.me;
    $('#whoami').innerHTML = '<b>' + (owner ? 'Dueño' : 'Vendedor') + '</b>' + (who.email ? '<small>' + esc(who.email) + '</small>' : '') +
      (!owner ? '<small>' + (who.sedes.length ? who.sedes.map(sedeName).join(' · ') : 'Ambas sedes') + '</small>' : '');
    show(sessionStorage.getItem('mqg_tab') || (owner ? 'dash' : 'pedidos'));
    if (M.online && M.status() === 'empty') { if (owner) offerSeed(); else toast('La tienda aún no tiene catálogo: pídele al dueño que lo cargue.'); }
  }
  function offerSeed() {
    openModal('<h3>Primera vez en línea</h3><p>La base de datos está vacía. Sube el catálogo inicial (101 productos, packs, promos, ruleta, sedes y stock) para empezar a vender.</p>' +
      '<button class="btn btn--gold btn--block" id="seedBtn">Cargar catálogo inicial</button>');
    $('#seedBtn').addEventListener('click', async (e) => {
      e.target.disabled = true; e.target.textContent = 'Cargando…';
      try { await M.seedCatalog(); closeModal(); toast('Catálogo cargado ✓'); rerender(); }
      catch (er) { e.target.disabled = false; e.target.textContent = 'Cargar catálogo inicial'; toast(er.message); }
    });
  }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; const msg = $('#loginMsg');
    if (!M.online) {
      if (f.pin.value === String(db().settings.adminPin)) { sessionStorage.setItem('mqg_admin', '1'); enter(); }
      else msg.textContent = 'PIN incorrecto.';
      return;
    }
    const b = f.querySelector('button'); b.disabled = true; msg.textContent = '';
    try { await M.adminLogin(f.email.value, f.password.value); f.password.value = ''; enter(); }
    catch (er) { msg.textContent = er.message; }
    b.disabled = false;
  });
  $('#forgot').addEventListener('click', async () => {
    const f = $('#loginForm'); const msg = $('#loginMsg');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) { msg.textContent = 'Escribe primero tu correo arriba y vuelve a presionar aquí.'; f.email.focus(); return; }
    const b = $('#forgot'); b.disabled = true;
    try { await M.sendReset(f.email.value); msg.className = 'form__msg ok'; msg.textContent = 'Listo: revisa tu correo (también Spam) y abre el enlace en este mismo navegador.'; }
    catch (er) { msg.className = 'form__msg err'; msg.textContent = er.message; }
    b.disabled = false;
  });
  const showPw = () => { $('#loginForm').hidden = true; $('#pwForm').hidden = false; $('#login').hidden = false; $('#app').hidden = true; $('#pwForm').pw1.focus(); };
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; const msg = $('#pwMsg');
    if (f.pw1.value !== f.pw2.value) { msg.textContent = 'Las dos contraseñas no son iguales.'; return; }
    const b = f.querySelector('button'); b.disabled = true; msg.textContent = '';
    try { await M.setPassword(f.pw1.value); f.reset(); $('#pwForm').hidden = true; $('#loginForm').hidden = false; enter(); toast('Contraseña cambiada ✓'); }
    catch (er) { msg.textContent = er.message; }
    b.disabled = false;
  });
  $('#logout').addEventListener('click', async () => { sessionStorage.removeItem('mqg_admin'); if (M.online) await M.adminLogout(); location.reload(); });
  M.onError((m) => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 6000); });

  // ---------- navegación ----------
  let tab = 'dash';
  const views = {};
  function show(t) {
    tab = allowed(t) ? t : (M.isOwner() ? 'dash' : 'pedidos'); sessionStorage.setItem('mqg_tab', tab);
    $$('#tabs button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
    $$('#tabs button').forEach((b) => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); });
    views[tab](); badge();
  }
  // premios en espera, junto al nombre de la pestaña
  function badge() { const n = db().rewards.filter((r) => M.rewardState(r) === 'espera').length, b = $('#tabs [data-tab="premios"]'); if (b) b.innerHTML = 'Premios' + (n ? '<i class="cnt">' + n + '</i>' : ''); }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  const main = () => $('#main');
  const rerender = () => views[tab]();

  // ---------- imagen: subir y comprimir ----------
  function fileToDataURL(file, max) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', .8));
        };
        img.onerror = rej; img.src = fr.result;
      };
      fr.onerror = rej; fr.readAsDataURL(file);
    });
  }

  // ================= RESUMEN =================
  views.dash = function () {
    const d = db();
    const valid = d.orders.filter((o) => o.status !== 'cancelado');
    const today = new Date().toDateString();
    const todayOrders = valid.filter((o) => new Date(o.date).toDateString() === today);
    const sales = valid.reduce((s, o) => s + o.total, 0);
    const free = M.stockFree();
    const low = free ? [] : d.products.filter((p) => p.active && SEDES.some((k) => M.stockOf(p, k) <= 2));
    const raffleN = d.raffle.filter((r) => r.month === d.settings.raffleMonth).length;
    const pend = d.rewards.filter((r) => M.rewardState(r) === 'espera').length;
    const bySede = SEDES.map((k) => ({ k, n: valid.filter((o) => o.sede === k).length, s: valid.filter((o) => o.sede === k).reduce((a, o) => a + o.total, 0) }));
    main().innerHTML = '<div class="ph"><div><h2>Resumen</h2><p>Así va Suplementos MQG.</p></div></div>' +
      (M.needs15 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 15_caja.sql (SQL Editor → Run) para que la Caja cuente cada pedido de la web el día en que se pagó. Luego recarga esta página.</div>' : '') +
      (M.needs14 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 14_ventas_premios.sql (SQL Editor → Run) para descontar stock en las ventas de tienda, aceptar el DNI en la web y que los vendedores vean los premios. Luego recarga esta página.</div>' : '') +
      (M.needs13 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 13_fechas_promos.sql (SQL Editor → Run) para poder poner fecha de inicio y fin a las promos. Luego recarga esta página.</div>' : '') +
      (M.needs12 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 12_descuentos_clientes.sql (SQL Editor → Run) para activar el descuento por juntar productos y el botón de reiniciar clientes. Luego recarga esta página.</div>' : '') +
      (M.needs11 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 11_stock_libre.sql (SQL Editor → Run) para vender sin control de stock hasta que cargues el stock real. Luego recarga esta página.</div>' : '') +
      (free ? '<div class="note"><b>Stock libre activado.</b> Todos los productos salen disponibles y los pedidos no descuentan stock. Cuando cargues el stock real, cámbialo en <b>Configuración → Control de stock</b>.</div>' : '') +
      (M.needs06 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 06_redondeo.sql (SQL Editor → Run) para que las promos de verano terminen en 9.90 (ej. S/ 409.90). Luego recarga esta página.</div>' : '') +
      (M.needs05 && !M.needs04 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 05_promos_dni.sql (SQL Editor → Run) para activar las promos de proteína + quemador, el DNI y la ruleta de la tienda. Luego recarga esta página.</div>' : '') +
      (M.needs04 ? '<div class="note note--warn"><b>Falta un paso en Supabase.</b> Ejecuta el archivo 04_fidelidad.sql (SQL Editor → Run) para activar la ficha de clientes, la compra mínima para sellos y la ruleta al entregar.</div>' : '') +
      '<div class="kpis">' +
      kpi('Ventas totales', money(sales), valid.length + ' pedidos') +
      kpi('Pedidos de hoy', todayOrders.length, money(todayOrders.reduce((s, o) => s + o.total, 0))) +
      bySede.map((b) => kpi(sedeName(b.k), money(b.s), b.n + ' pedidos')).join('') +
      kpi('Clientes', M.customers().length, 'con al menos 1 pedido') +
      kpi('Sorteo del mes', raffleN, 'participantes') +
      kpi('Premios en espera', pend, 'por entregar') +
      kpi('Productos activos', d.products.filter((p) => p.active).length, free ? 'stock libre' : low.length + ' con stock bajo') +
      '</div>' +
      '<div class="grid2"><div class="panel"><h3>Stock bajo (≤ 2)</h3>' +
      (free ? '<p class="fine">Sin control de stock por ahora: la tienda vende todo como disponible.</p>' : low.length ? '<div class="tbl-wrap"><table><thead><tr><th>Producto</th>' + SEDES.map((k) => '<th>' + esc(sedeName(k)) + '</th>').join('') + '</tr></thead><tbody>' +
        low.slice(0, 12).map((p) => '<tr><td class="pname"><b>' + esc(p.name) + '</b><small>' + esc(p.detail) + '</small></td>' + SEDES.map((k) => { const n = M.stockOf(p, k); return '<td class="n"><span class="pill ' + (n === 0 ? 'pill--bad' : n <= 2 ? 'pill--warn' : 'pill--ok') + '">' + n + '</span></td>'; }).join('') + '</tr>').join('') +
        '</tbody></table></div>' + (low.length > 12 ? '<p class="fine">y ' + (low.length - 12) + ' más en Productos y stock.</p>' : '') : '<p class="fine">Todo con stock.</p>') +
      '</div><div class="panel"><h3>Últimos pedidos</h3>' + ordersTable(d.orders.slice(0, 6), true) + '</div></div>';
  };
  const kpi = (l, v, s) => '<div class="kpi"><span>' + esc(l) + '</span><b>' + esc(String(v)) + '</b><small>' + esc(s) + '</small></div>';

  // ================= PRODUCTOS =================
  let pf = { q: '', cat: '', only: '' };
  views.productos = function () {
    const q = pf.q.toLowerCase();
    let list = db().products.filter((p) => (!pf.cat || p.cat === pf.cat) && (!q || (p.name + ' ' + p.brand + ' ' + p.detail + ' ' + p.id).toLowerCase().includes(q)));
    if (pf.only === 'low') list = list.filter((p) => SEDES.some((k) => M.stockOf(p, k) <= 2));
    if (pf.only === 'promo') list = list.filter((p) => p.promo || p.gift);
    if (pf.only === 'off') list = list.filter((p) => !p.active);
    const own = M.isOwner();
    const cell = (html, txt) => own ? html : '<span class="ro">' + txt + '</span>';
    main().innerHTML = '<div class="ph"><div><h2>' + (own ? 'Productos y stock' : 'Stock') + '</h2><p>' + (own ? db().products.length + ' productos. Los cambios se guardan al salir de cada casilla.' : 'Actualiza el stock de tu sede: el cambio se guarda al salir de la casilla. Los precios solo los cambia el dueño.') + '</p>' +
      (M.stockFree() ? '<p class="fine"><b>Stock libre activado:</b> la tienda vende sin mirar estos números. Puedes ir cargando el stock real; empezará a contar cuando el dueño active el control de stock en Configuración.</p>' : '') + '</div>' +
      '<div class="bar"><input id="pq" type="search" placeholder="Buscar…" value="' + esc(pf.q) + '">' +
      '<select id="pcat"><option value="">Todas las categorías</option>' + M.CATS.map((c) => '<option value="' + c.id + '"' + (pf.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
      '<select id="ponly"><option value="">Todos</option><option value="low"' + (pf.only === 'low' ? ' selected' : '') + '>Stock bajo</option><option value="promo"' + (pf.only === 'promo' ? ' selected' : '') + '>Con promo o regalo</option><option value="off"' + (pf.only === 'off' ? ' selected' : '') + '>Ocultos</option></select>' +
      (own ? '<button class="tbtn tbtn--gold" data-newp>+ Nuevo producto</button>' : '') + '</div></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th></th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Promo</th><th>Regalo</th>' + SEDES.map((k) => '<th>Stock ' + esc(sedeName(k)) + '</th>').join('') + (own ? '<th>Top</th><th>Visible</th><th></th>' : '') + '</tr></thead><tbody>' +
      (list.length ? list.map((p) => '<tr data-id="' + esc(p.id) + '">' +
        '<td><img class="thumb" src="' + esc(p.thumb || p.img) + '" alt="" loading="lazy"></td>' +
        '<td class="pname"><b>' + esc(p.name) + '</b><small>' + esc((p.brand ? p.brand + ' · ' : '') + p.detail) + '</small></td>' +
        '<td><span class="pill">' + esc(catName(p.cat)) + '</span></td>' +
        '<td>' + cell('<input class="cell-in" data-f="price" type="number" min="0" step="0.5" value="' + p.price + '">', money(p.price)) + '</td>' +
        '<td>' + cell('<input class="cell-in" data-f="promo" type="number" min="0" step="0.5" placeholder="—" value="' + (p.promo || '') + '">', p.promo ? money(p.promo) : '—') + '</td>' +
        '<td>' + cell('<input class="cell-in w" data-f="gift" placeholder="—" value="' + esc(p.gift || '') + '">', esc(p.gift || '—')) + '</td>' +
        SEDES.map((k) => '<td>' + (M.canSede(k) ? '<input class="cell-in' + (M.stockOf(p, k) === 0 ? ' out' : '') + '" data-f="stock" data-sede="' + k + '" type="number" min="0" step="1" value="' + M.stockOf(p, k) + '">' : '<span class="ro">' + M.stockOf(p, k) + '</span>') + '</td>').join('') +
        (own ? '<td><button class="toggle" data-tg="top" aria-pressed="' + !!p.top + '" aria-label="Destacado"></button></td>' +
        '<td><button class="toggle" data-tg="active" aria-pressed="' + !!p.active + '" aria-label="Visible"></button></td>' +
        '<td><button class="tbtn" data-editp>Editar</button></td>' : '') + '</tr>').join('') : '<tr><td colspan="12" class="empty-row">Sin resultados.</td></tr>') +
      '</tbody></table></div>';
    $('#pq').addEventListener('input', (e) => { pf.q = e.target.value; const pos = e.target.selectionStart; views.productos(); const i = $('#pq'); i.focus(); i.setSelectionRange(pos, pos); });
    $('#pcat').addEventListener('change', (e) => { pf.cat = e.target.value; views.productos(); });
    $('#ponly').addEventListener('change', (e) => { pf.only = e.target.value; views.productos(); });
  };

  // edición en línea
  document.addEventListener('change', (e) => {
    const inp = e.target.closest('.cell-in'); if (!inp) return;
    const tr = inp.closest('tr'); const p = M.product(tr.dataset.id); if (!p) return;
    const f = inp.dataset.f; const v = inp.value.trim();
    if (f !== 'stock' && !M.isOwner()) return;
    if (f === 'stock' && !M.canSede(inp.dataset.sede)) return;
    if (f === 'price') { const n = Number(v); if (!(n > 0)) { toast('Precio inválido'); inp.value = p.price; return; } p.price = n; }
    else if (f === 'promo') { const n = Number(v); p.promo = v && n > 0 ? n : null; if (p.promo && p.promo >= p.price) toast('Ojo: la promo es mayor o igual al precio regular, no se mostrará'); }
    else if (f === 'gift') p.gift = v;
    else if (f === 'stock') { p.stock[inp.dataset.sede] = Math.max(0, Math.floor(Number(v) || 0)); inp.classList.toggle('out', p.stock[inp.dataset.sede] === 0); }
    M.save(); toast('Guardado ✓');
  });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-tg]')) {
      const p = M.product(t.closest('tr').dataset.id); const k = t.dataset.tg;
      p[k] = !p[k]; t.setAttribute('aria-pressed', String(p[k])); M.save(); toast(k === 'active' ? (p.active ? 'Visible en la tienda' : 'Oculto de la tienda') : 'Guardado ✓');
    } else if (t.matches('[data-editp]')) editProduct(t.closest('tr').dataset.id);
    else if (t.matches('[data-newp]')) editProduct(null);
  });

  function editProduct(id) {
    const p = id ? M.product(id) : { id: '', name: '', brand: '', cat: 'whey', detail: '', price: 0, promo: null, gift: '', img: '', thumb: '', top: false, active: true, stock: { moquegua: 0, ilo: 0 } };
    openModal('<h3>' + (id ? 'Editar producto' : 'Nuevo producto') + '</h3><p>' + (id ? 'Código ' + esc(p.id) : 'Completa los datos.') + '</p>' +
      '<form class="form" id="pform">' +
      '<div style="display:flex;gap:14px;align-items:center"><img id="pimg" class="thumb" style="width:80px;height:100px" src="' + esc(p.thumb || p.img || 'img/logo.jpg') + '" alt="">' +
      '<div style="display:grid;gap:8px;flex:1"><label>Subir imagen<input type="file" accept="image/*" id="pfile"></label><label>o enlace de imagen<input name="img" value="' + esc(p.img && !p.img.startsWith('data:') ? p.img : '') + '" placeholder="https://…"></label></div></div>' +
      '<label>Nombre<input name="name" required value="' + esc(p.name) + '"></label>' +
      '<div class="row2"><label>Marca<input name="brand" value="' + esc(p.brand) + '"></label>' +
      '<label>Categoría<select name="cat">' + M.CATS.map((c) => '<option value="' + c.id + '"' + (p.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label></div>' +
      '<label>Detalle (tamaño · sabor)<input name="detail" value="' + esc(p.detail) + '"></label>' +
      '<div class="row2"><label>Precio regular (S/)<input name="price" type="number" min="0" step="0.5" required value="' + (p.price || '') + '"></label>' +
      '<label>Precio promocional (S/)<input name="promo" type="number" min="0" step="0.5" value="' + (p.promo || '') + '" placeholder="Vacío = sin promo"></label></div>' +
      '<label>Regalo por compra individual<input name="gift" value="' + esc(p.gift) + '" placeholder="Ej. Shaker MQG"></label>' +
      '<div class="row2">' + SEDES.map((k) => '<label>Stock ' + esc(sedeName(k)) + '<input name="st_' + k + '" type="number" min="0" step="1" value="' + M.stockOf(p, k) + '"></label>').join('') + '</div>' +
      '<div style="display:flex;gap:10px;justify-content:space-between;margin-top:6px">' +
      (id ? '<button type="button" class="tbtn tbtn--danger" id="pdel">Eliminar</button>' : '<span></span>') +
      '<button class="btn btn--gold btn--sm">Guardar</button></div></form>');
    let uploaded = null;
    $('#pfile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { uploaded = await fileToDataURL(f, 700); $('#pimg').src = uploaded; } catch (er) { toast('No se pudo leer la imagen'); }
    });
    if (id) $('#pdel').addEventListener('click', () => {
      if (!confirm('¿Eliminar “' + p.name + '” del catálogo? Si solo quieres esconderlo, usa el interruptor “Visible”.')) return;
      db().products = db().products.filter((x) => x.id !== id);
      db().packs.forEach((pk) => { pk.items = pk.items.filter((x) => x !== id); });
      M.save(); closeModal(); rerender(); toast('Producto eliminado');
    });
    $('#pform').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      if (f.dataset.busy) return;
      const price = Number(f.price.value);
      if (!(price > 0)) { toast('Escribe un precio válido'); return; }
      const target = id ? p : Object.assign(p, { id: M.uid('n').toLowerCase() });
      target.name = f.name.value.trim(); target.brand = f.brand.value.trim(); target.cat = f.cat.value; target.detail = f.detail.value.trim();
      target.price = price; target.promo = Number(f.promo.value) > 0 ? Number(f.promo.value) : null; target.gift = f.gift.value.trim();
      SEDES.forEach((k) => { target.stock[k] = Math.max(0, Math.floor(Number(f['st_' + k].value) || 0)); });
      if (uploaded) {
        f.dataset.busy = '1';
        try { uploaded = await M.uploadImage(uploaded, 'producto'); } catch (er) { delete f.dataset.busy; toast(er.message); return; }
        target.img = uploaded; target.thumb = uploaded;
      }
      else if (f.img.value.trim()) { target.img = f.img.value.trim(); target.thumb = f.img.value.trim(); }
      if (!target.img) { target.img = 'img/logo.jpg'; target.thumb = 'img/logo.jpg'; }
      if (!id) db().products.unshift(target);
      M.save(); closeModal(); rerender(); toast('Producto guardado ✓');
    });
  }

  // ================= PROMOS Y FLYERS =================
  // Packs: tarjetas con su flyer. Combos con creatina (packs con group): un flyer para todo el grupo y su lista debajo.
  const pv = { q: '', open: {} };
  const dayTxt = (d) => Number(d.slice(8)) + ' ' + MESES[Number(d.slice(5, 7)) - 1].slice(0, 3);
  const whenTxt = (pk) => { const w = M.packWhen(pk); return !pk.from && !pk.to ? '' : w === 'fin' ? 'Terminó el ' + dayTxt(pk.to) : w === 'pronto' ? 'Empieza el ' + dayTxt(pk.from) : pk.to ? 'Hasta el ' + dayTxt(pk.to) : 'Desde el ' + dayTxt(pk.from); };
  const whenPill = (pk) => { const t = whenTxt(pk), w = M.packWhen(pk); return t ? '<em class="pill ' + (w === 'fin' ? 'pill--bad' : w === 'pronto' ? 'pill--blue' : 'pill--ok') + '">' + t + '</em>' : ''; };
  const packCard = (pk) => '<article class="pmo' + (M.packLive(pk) ? '' : ' is-off') + '" data-pack="' + esc(pk.id) + '">' +
    '<div class="pmo__im">' + (pk.image ? '<img loading="lazy" src="' + esc(pk.image) + '" alt="">' : pk.items.slice(0, 3).map((id) => { const p = M.product(id); return p ? '<img loading="lazy" class="mini" src="' + esc(p.thumb) + '" alt="">' : ''; }).join('')) + (pk.active ? '' : '<span class="pill pill--bad">Oculta</span>') + '</div>' +
    '<div class="pmo__tx"><b>' + esc(pk.name) + '</b><small>' + pk.items.map((id) => { const p = M.product(id); return p ? esc(p.name) : '<span style="color:var(--hot)">' + esc(id) + ' (no existe)</span>'; }).join(' + ') + '</small>' + whenPill(pk) + '</div>' +
    '<label class="pmo__pr">Precio S/<input type="number" min="1" step="0.5" value="' + pk.price + '" data-pkprice aria-label="Precio de ' + esc(pk.name) + '"></label>' +
    '<div class="pmo__bt"><label class="tbtn tbtn--gold">Cambiar flyer<input type="file" accept="image/*" data-pkflyer hidden></label><button class="tbtn" data-editpack>Editar</button><button class="tbtn" data-packtg>' + (pk.active ? 'Ocultar' : 'Mostrar') + '</button><button class="tbtn" data-duppack>Duplicar</button><button class="tbtn pmo__wide" data-dates>' + (pk.from || pk.to ? 'Cambiar fechas' : 'Poner fechas') + '</button></div></article>';
  const packRow = (pk) => '<li class="pmr' + (M.packLive(pk) ? '' : ' is-off') + '" data-pack="' + esc(pk.id) + '"><span><b>' + esc(pk.name.replace(/^Combo (?=[^12])/, '')) + '</b>' + (pk.active ? '' : ' <em class="pill pill--bad">Oculta</em>') + ' ' + whenPill(pk) + '</span>' +
    '<label class="pmo__pr">S/<input type="number" min="1" step="0.5" value="' + pk.price + '" data-pkprice aria-label="Precio de ' + esc(pk.name) + '"></label>' +
    '<button class="tbtn" data-packtg>' + (pk.active ? 'Ocultar' : 'Mostrar') + '</button><button class="tbtn" data-editpack>Editar</button></li>';
  const sheetsOf = () => { const out = []; db().packs.filter((pk) => pk.group).forEach((pk) => { const k = pk.sheet || pk.group + pk.fam; let s = out.find((x) => x.k === k); if (!s) out.push(s = { k, img: pk.sheet || '', fam: pk.fam, group: pk.group, list: [] }); s.list.push(pk); }); return out; };
  const sheetCard = (s) => '<article class="pmo pmo--sheet" data-sheet="' + esc(s.k) + '"><div class="pmo__im">' + (s.img ? '<img loading="lazy" src="' + esc(s.img) + '" alt="">' : '') + '</div>' +
    '<div class="pmo__tx"><b>' + esc(s.fam) + '</b><small>' + (s.group === 'cx' ? 'Combo 1 y Combo 2' : 'Combos con 3 regalos') + ' · ' + plural(s.list.filter(M.packLive).length, 'combo') + ' en la tienda</small></div>' +
    '<div class="pmo__bt"><label class="tbtn tbtn--gold">Cambiar flyer<input type="file" accept="image/*" data-shflyer hidden></label><button class="tbtn pmo__wide" data-dates>Poner fechas a todo el flyer</button></div>' +
    '<details data-open="' + esc(s.k) + '"' + (pv.open[s.k] ? ' open' : '') + '><summary>Precios y combos (' + s.list.length + ')</summary><ul class="pmrs">' + s.list.map(packRow).join('') + '</ul></details></article>';
  // promos que venían con la tienda y alguien eliminó: se pueden recuperar
  const lostPacks = () => ((window.MQG_DEFAULTS || {}).packs || []).filter((d) => !db().packs.some((p) => p.id === d.id) && d.items.every((id) => M.product(id)));
  function smartPanel() {
    const c = Object.assign({}, M.SMART, db().settings.smart);
    return '<details class="panel fold" data-open="smart"' + (pv.open.smart ? ' open' : '') + '><summary><b>Descuento por juntar productos</b><small>' + (!M.has12() ? 'Falta ejecutar el archivo 12 en Supabase' : c.on === false ? 'Apagado' : '−' + money(c.off) + ' desde ' + money(c.min)) + '</small></summary>' +
      (M.has12() ? '' : '<div class="note note--warn">Para activarlo ejecuta 12_descuentos_clientes.sql en Supabase (SQL Editor → Run) y recarga esta página.</div>') +
      '<form class="form" id="smf"><label class="check"><input type="checkbox" name="on"' + (c.on === false ? '' : ' checked') + '> <span>Activado</span></label>' +
      '<p class="fine">Si el cliente agrega sueltos los productos de una promo, paga el precio de esa promo. Si no forman ninguna, gana este descuento. Se aplica solo uno: el que más le conviene. No cuenta para packs ni combos, que ya tienen su descuento.</p>' +
      '<div class="grid3"><label>Desde (S/)<input name="min" type="number" min="1" step="1" value="' + c.min + '" required></label><label>Descuento (S/)<input name="off" type="number" min="0" step="1" value="' + c.off + '" required></label><label>Mínimo de productos<input name="units" type="number" min="1" max="10" value="' + c.units + '" required></label></div>' +
      '<p class="fine">Compras más chicas que se parecen a una promo (por ejemplo proteína + creatina de otra marca):</p>' +
      '<div class="grid3"><label>Desde (S/)<input name="simMin" type="number" min="1" step="1" value="' + c.simMin + '" required></label><label>Descuento (S/)<input name="simOff" type="number" min="0" step="1" value="' + c.simOff + '" required></label></div>' +
      '<div><button class="btn btn--gold btn--sm"' + (M.has12() ? '' : ' disabled') + '>Guardar descuento</button></div></form></details>';
  }
  views.packs = function () {
    const st = db().settings, plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const hit = (pk) => !pv.q || plain(pk.name + ' ' + (pk.tagline || '') + ' ' + pk.items.map((id) => (M.product(id) || {}).name || '').join(' ')).includes(plain(pv.q));
    const packsMain = db().packs.filter((pk) => !pk.group && hit(pk)), sheets = sheetsOf().filter((s) => s.list.some(hit)), lost = lostPacks();
    main().innerHTML = '<div class="ph"><div><h2>Promos y flyers</h2><p>Toca “Cambiar flyer” y elige la foto: sale en la tienda al momento.</p></div><div class="bar"><input id="pvq" type="search" placeholder="Buscar promo" value="' + esc(pv.q) + '"><button class="btn btn--gold btn--sm" data-newpack>+ Agregar promo</button></div></div>' +
      '<h3 class="sub">Packs <small class="muted">' + packsMain.length + '</small></h3>' +
      (packsMain.length ? '<div class="pmos">' + packsMain.map(packCard).join('') + '</div>' : '<p class="fine">' + (pv.q ? 'Ningún pack con “' + esc(pv.q) + '”.' : 'Aún no hay packs. Toca “+ Agregar promo”.') + '</p>') +
      (sheets.length ? '<h3 class="sub">Combos con creatina <small class="muted">Verano Fitness</small></h3><p class="muted" style="margin:-4px 0 12px">Cada flyer muestra varios combos. Si cambias un precio, cambia también el flyer.</p><div class="pmos">' + sheets.map(sheetCard).join('') + '</div>' : '') +
      '<h3 class="sub">Reglas y más promos</h3>' + smartPanel() + comboPanel() +
      '<details class="panel fold" data-open="gift"' + (pv.open.gift ? ' open' : '') + '><summary><b>Regalo por monto y 1ra compra</b><small>' + (st.giftThreshold > 0 ? 'Regalo desde ' + money(st.giftThreshold) + ' · ' : '') + '1ra compra −' + st.firstPct + '%</small></summary><form class="form" id="giftForm"><div class="grid3">' +
      '<label>Descuento 1ra compra web (%)<input name="firstPct" type="number" min="0" max="50" value="' + st.firstPct + '"></label>' +
      '<label>Regalo por compras desde (S/)<input name="giftThreshold" type="number" min="0" value="' + st.giftThreshold + '"></label>' +
      '<label>Regalo por monto<input name="thresholdGift" value="' + esc(st.thresholdGift) + '"></label></div>' +
      '<label>Nota debajo de los packs (ej. agrega S/ 10 y llévate una barra)<input name="packAddon" value="' + esc(st.packAddon || '') + '"></label>' +
      '<div><button class="btn btn--gold btn--sm">Guardar reglas</button></div></form></details>' +
      (lost.length ? '<details class="panel fold" data-open="lost"' + (pv.open.lost ? ' open' : '') + '><summary><b>Promos eliminadas</b><small>' + lost.length + ' se pueden recuperar</small></summary><ul class="pmrs">' + lost.map((d) => '<li class="pmr"><span><b>' + esc(d.name) + '</b></span><span>' + money(d.price) + '</span><button class="tbtn tbtn--gold" data-backpack="' + esc(d.id) + '">Recuperar</button></li>').join('') + '</ul></details>' : '') +
      '<div class="bar"><a class="tbtn tbtn--a" target="_blank" rel="noopener" href="imprimir.html?tipo=promos">PDF de promociones</a><a class="tbtn tbtn--a" target="_blank" rel="noopener" href="imprimir.html?tipo=productos">PDF de productos</a><a class="tbtn tbtn--a" target="_blank" rel="noopener" href="catalogo.html?tipo=todo">Catálogo con fotos</a></div>';
    $('#pvq').addEventListener('input', (e) => { pv.q = e.target.value; const pos = e.target.selectionStart; views.packs(); const i = $('#pvq'); i.focus(); i.setSelectionRange(pos, pos); });
    $$('[data-open]', main()).forEach((d) => d.addEventListener('toggle', () => { pv.open[d.dataset.open] = d.open; }));
    $('#smf').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target, n = (k) => Math.max(0, Number(f[k].value) || 0);
      if (n('off') >= n('min') || n('simOff') >= n('simMin')) { toast('El descuento debe ser menor que el monto “Desde”'); return; }
      st.smart = { on: f.on.checked, min: n('min'), off: n('off'), units: Math.max(1, Math.round(n('units'))), simMin: n('simMin'), simOff: n('simOff') };
      M.save(); views.packs(); toast('Descuento guardado ✓');
    });
    $('#giftForm').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      st.firstPct = Math.max(0, Number(f.firstPct.value) || 0); st.giftThreshold = Math.max(0, Number(f.giftThreshold.value) || 0); st.thresholdGift = f.thresholdGift.value.trim(); st.packAddon = f.packAddon.value.trim();
      M.save(); toast('Reglas guardadas ✓');
    });
    $('#cbf').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target, old = st.combo || {};
      const ids = $$('[name="b"]:checked', f).map((i) => i.value), prots = $$('[name="p"]:checked', f).map((i) => i.value);
      const gifts = f.gifts.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
      if (f.active.checked && (!ids.length || !prots.length)) { toast('Marca al menos un quemador y una proteína'); return; }
      st.combo = { active: f.active.checked, title: old.title || 'Proteína + quemador', proteins: prots,
        burners: ids.map((id) => ({ id, off: Math.max(0, Number(f['off-' + id].value) || 0), us: f['us-' + id].checked })),
        gifts, cents: Math.min(0.99, Math.max(0, Number(f.cents.value) || 0)), round: f.round.value === '9.90' ? '9.90' : '' };
      M.save(); toast('Promos de verano guardadas ✓'); views.packs();
    });
  };
  // promos de verano: el cliente elige el quemador y el regalo
  function comboPanel() {
    const cb = db().settings.combo || { active: false, proteins: [], burners: [], gifts: [], cents: 0.1 };
    const has = (id) => (cb.proteins || []).includes(id), bOf = (id) => (cb.burners || []).find((b) => b.id === id);
    const prots = db().products.filter((p) => ['aisladas', 'whey'].includes(p.cat) || has(p.id));
    const burners = db().products.filter((p) => p.cat === 'quemadores' || bOf(p.id));
    const ex = burners.find((p) => bOf(p.id) && bOf(p.id).us) || burners.find((p) => bOf(p.id)) || burners[0], pr = prots.find((p) => p.id === 'p94' && has(p.id)) || prots.find((p) => has(p.id) && p.price >= 250) || prots.find((p) => has(p.id)) || prots[0];
    const exOff = ex ? (bOf(ex.id) ? Number(bOf(ex.id).off) || 0 : 30) : 30, cents = cb.cents != null ? Number(cb.cents) : 0.1, r990 = cb.round === '9.90' && M.has06();
    return '<details class="panel fold" data-open="combo"' + (pv.open.combo ? ' open' : '') + '><summary><b>Promos proteína + quemador</b><small>' + (cb.active !== false && (cb.proteins || []).length ? (cb.proteins || []).length + ' proteínas en promo' : 'Apagadas') + '</small></summary>' +
      (M.has05() ? (M.has06() ? '' : '<div class="note note--warn">Para redondear a precios que terminan en 9.90 falta ejecutar 06_redondeo.sql en Supabase. Mientras tanto se restan los céntimos.</div>') : '<div class="note note--warn">Para que salgan en la tienda falta ejecutar 05_promos_dni.sql en Supabase.</div>') +
      '<form class="form" id="cbf"><label class="check"><input type="checkbox" name="active"' + (cb.active !== false && cb.proteins && cb.proteins.length ? ' checked' : '') + '> <span>Mostrar estas promos en la tienda</span></label>' +
      '<p class="fine">Cada proteína marcada sale con un selector de quemador. Precio = proteína + quemador − descuento del quemador' + (r990 ? ', llevado al precio terminado en 9.90 más cercano' : ' − céntimos') +
      (ex && pr ? '. Ej.: ' + money(pr.price) + ' + ' + money(ex.price) + ' = ' + money(pr.price + ex.price) + ' − ' + money(exOff) + ' = ' + money(pr.price + ex.price - exOff) + ' → <b>' + money(M.comboPrice(pr.price + ex.price, exOff, cb)) + '</b>' : '') + '.</p>' +
      '<h4 class="hsub">Quemadores</h4><div class="cb-burners">' + burners.map((p) => { const b = bOf(p.id); return '<div class="cb-b"><label class="check"><input type="checkbox" name="b" value="' + esc(p.id) + '"' + (b ? ' checked' : '') + '> <span><b>' + esc(p.name) + '</b><br><small class="muted">' + esc(p.brand) + ' · ' + money(p.price) + '</small></span></label>' +
        '<label>Descuento S/<input type="number" min="0" step="0.5" name="off-' + esc(p.id) + '" value="' + (b ? b.off : 30) + '"></label><label class="check"><input type="checkbox" name="us-' + esc(p.id) + '"' + (b && b.us ? ' checked' : '') + '> <span>Americano</span></label></div>'; }).join('') + '</div>' +
      '<h4 class="hsub">Proteínas (' + (cb.proteins || []).length + ' en promo)</h4><div class="cb-prots">' + prots.map((p) => '<label class="check"><input type="checkbox" name="p" value="' + esc(p.id) + '"' + (has(p.id) ? ' checked' : '') + '> <span>' + esc(p.name) + ' <small class="muted">· ' + esc(p.detail) + ' · ' + money(p.price) + '</small></span></label>').join('') + '</div>' +
      '<label>Regalos a escoger (separados por coma)<input name="gifts" maxlength="200" value="' + esc((cb.gifts || []).join(', ')) + '"></label>' +
      '<div class="row2"><label>Redondeo del precio<select name="round">' + (M.has06() || cb.round === '9.90' ? '<option value="9.90"' + (cb.round === '9.90' ? ' selected' : '') + '>Terminar en 9.90 (el más cercano: 408 → 409.90)</option>' : '') + '<option value=""' + (cb.round === '9.90' ? '' : ' selected') + '>Restar céntimos (408 → 407.90)</option></select></label>' +
      '<label>Céntimos que se restan (S/)<input name="cents" type="number" min="0" max="0.99" step="0.01" value="' + cents + '"></label></div>' +
      '<div class="bar"><button class="btn btn--gold btn--sm">Guardar promos de verano</button></div></form></details>';
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const pid = () => t.closest('[data-pack]').dataset.pack;
    if (t.matches('[data-packtg]')) { const pk = M.pack(pid()); pk.active = !pk.active; M.save(); views.packs(); toast(pk.active ? 'Ya se ve en la tienda ✓' : 'Oculta: ya no sale en la tienda'); }
    else if (t.matches('[data-editpack]')) editPack(pid());
    else if (t.matches('[data-newpack]')) editPack(null);
    else if (t.matches('[data-duppack]')) editPack(null, M.pack(pid()));
    else if (t.matches('[data-dates]')) { const pc = t.closest('[data-pack]'); if (pc) datesModal([M.pack(pc.dataset.pack)], M.pack(pc.dataset.pack).name); else { const s = sheetsOf().find((x) => x.k === t.closest('[data-sheet]').dataset.sheet); datesModal(s.list, 'Combos ' + s.fam + ' (' + s.list.length + ')'); } }
    else if (t.matches('[data-backpack]')) {
      const def = window.MQG_DEFAULTS.packs, i = def.findIndex((d) => d.id === t.dataset.backpack), list = db().packs;
      // vuelve a su lugar: antes de la siguiente promo que todavía existe
      let at = list.length; for (let k = i + 1; k < def.length; k++) { const j = list.findIndex((p) => p.id === def[k].id); if (j >= 0) { at = j; break; } }
      const same = list.find((p) => p.group && p.group === def[i].group && p.fam === def[i].fam);
      list.splice(at, 0, Object.assign(JSON.parse(JSON.stringify(def[i])), same && same.sheet ? { sheet: same.sheet } : {}));
      M.save(); views.packs(); toast('Promo recuperada ✓');
    }
  });
  const dateFields = (pk) => '<div class="row2"><label>Empieza<input type="date" name="from" value="' + esc(pk.from || '') + '"' + (M.has13() ? '' : ' disabled') + '></label><label>Termina<input type="date" name="to" value="' + esc(pk.to || '') + '"' + (M.has13() ? '' : ' disabled') + '></label></div>' +
    '<p class="fine">' + (M.has13() ? 'Vacío = sin fecha. El último día también cuenta, hasta la medianoche. Fuera de esas fechas la promo sale sola de la tienda.' : 'Para usar fechas falta ejecutar 13_fechas_promos.sql en Supabase.') + '</p>';
  const readDates = (f) => { const a = f.from.value, b = f.to.value; if (a && b && a > b) { toast('La fecha de inicio debe ser antes que la de fin'); return null; } return { from: a, to: b }; };
  const setDates = (pk, d) => { ['from', 'to'].forEach((k) => { if (d[k]) pk[k] = d[k]; else delete pk[k]; }); };
  function datesModal(list, title) {
    const one = list.every((p) => p.from === list[0].from && p.to === list[0].to) ? list[0] : {};
    openModal('<h3>Fechas de la promo</h3><p>' + esc(title) + '</p><form class="form" id="dtf">' + dateFields(one) + '<div class="bar"><button class="btn btn--gold btn--sm"' + (M.has13() ? '' : ' disabled') + '>Guardar fechas</button><button type="button" class="tbtn" id="dtx"' + (M.has13() ? '' : ' disabled') + '>Quitar fechas</button><button type="button" class="tbtn" data-close>Cancelar</button></div></form>');
    const ids = list.map((p) => p.id);
    const put = (d) => { ids.map(M.pack).filter(Boolean).forEach((p) => setDates(p, d)); M.save(); closeModal(); views.packs(); };
    $('#dtf').addEventListener('submit', (e) => { e.preventDefault(); const d = readDates(e.target); if (!d) return; put(d); const p = M.pack(ids[0]); toast(p && whenTxt(p) ? 'Guardado: ' + whenTxt(p).toLowerCase() + ' ✓' : 'Sin fechas ✓'); });
    $('#dtx').addEventListener('click', () => { put({}); toast('Sin fechas ✓'); });
  }
  function delPack(id) {
    const pk = M.pack(id);
    openModal('<h3>¿Eliminar esta promo?</h3><p><b>' + esc(pk.name) + '</b> · ' + money(pk.price) + '</p><p class="fine">Si solo quieres que no salga por un tiempo, usa “Ocultar”.</p><div class="bar"><button class="btn btn--gold btn--sm" id="dlhide">Solo ocultar</button><button class="tbtn tbtn--danger" id="dlok">Sí, eliminar</button><button class="tbtn" data-close>Cancelar</button></div>');
    $('#dlhide').addEventListener('click', () => { pk.active = false; M.save(); closeModal(); views.packs(); toast('Oculta: ya no sale en la tienda'); });
    $('#dlok').addEventListener('click', () => { db().packs = db().packs.filter((x) => x.id !== id); M.save(); closeModal(); views.packs(); toast('Promo eliminada'); });
  }
  // cambios directos en la tarjeta: precio y flyer
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.matches('[data-pkprice]')) {
      const pk = M.pack(t.closest('[data-pack]').dataset.pack), v = Number(t.value);
      if (!(v > 0)) { t.value = pk.price; toast('Escribe un precio mayor que 0'); return; }
      pk.price = v; M.save(); toast('Precio guardado: ' + money(v) + ' ✓');
    } else if (t.matches('[data-pkflyer], [data-shflyer]') && t.files[0]) {
      const btn = t.closest('label'), was = btn.firstChild.textContent; btn.firstChild.textContent = 'Subiendo…'; btn.classList.add('is-busy');
      try {
        const url = await M.uploadImage(await fileToDataURL(t.files[0], 1500), 'promo');
        if (t.matches('[data-pkflyer]')) M.pack(t.closest('[data-pack]').dataset.pack).image = url;
        else { const k = t.closest('[data-sheet]').dataset.sheet, s = sheetsOf().find((x) => x.k === k); s.list.forEach((pk) => { pk.sheet = url; }); if (pv.open[k]) pv.open[url] = true; }
        M.save(); views.packs(); toast('Flyer cambiado ✓');
      } catch (er) { btn.firstChild.textContent = was; btn.classList.remove('is-busy'); t.value = ''; toast(er && er.message ? er.message : 'No se pudo leer la imagen'); }
    }
  });
  // src: promo que se está duplicando (la copia no existe hasta que la publicas)
  function editPack(id, src) {
    let pk = id ? M.pack(id) : src ? Object.assign(JSON.parse(JSON.stringify(src)), { id: '', name: src.name + ' (copia)', active: true }) : { id: '', name: '', tagline: '', items: [], price: 0, gift: '', active: true };
    const opts = db().products.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name + ' · ' + p.detail + ' — ' + money(p.price)) + '</option>').join('');
    openModal('<h3>' + (id ? 'Editar promo' : src ? 'Duplicar promo' : 'Agregar promo') + '</h3>' + (src ? '<p class="fine">Es una copia: cambia lo que quieras y publícala. La original no se toca.' + (pk.image ? ' El flyer también es el de la original.' : '') + '</p>' : '') + '<form class="form" id="pkform">' +
      (pk.group ? '' : '<label class="drop"><img id="pkimg" alt=""' + (pk.image ? ' src="' + esc(pk.image) + '"' : ' hidden') + '><span><b>1. Flyer</b><small id="pkimgt">' + (pk.image ? 'Toca para cambiarlo' : 'Toca para elegir la foto (opcional)') + '</small></span><input type="file" accept="image/*" id="pkimgf" hidden></label>') +
      '<label>' + (pk.group ? '' : '2. ') + 'Nombre<input name="name" required maxlength="90" placeholder="Ej. Pack Volumen" value="' + esc(pk.name) + '"></label>' +
      '<label>' + (pk.group ? '' : '3. ') + 'Productos que lleva<select id="pkadd"><option value="">+ Agregar un producto…</option>' + opts + '</select></label><div id="pkitems"></div>' +
      '<div class="row2"><label>' + (pk.group ? '' : '4. ') + 'Precio de la promo (S/)<input name="price" type="number" min="1" step="0.5" required value="' + (pk.price || '') + '"></label>' +
      '<label>' + (pk.group ? '' : '5. ') + 'Regalo (opcional)<input name="gift" value="' + esc(pk.gift || '') + '" placeholder="Ej. Shaker MQG"></label></div>' +
      '<details class="fold"' + (pk.from || pk.to ? ' open' : '') + '><summary><b>Fechas</b><small>' + (whenTxt(pk) || 'sin fecha') + '</small></summary>' + dateFields(pk) + '</details>' +
      '<details class="fold"><summary><b>Más opciones</b><small>frase, precio normal, etiqueta y color</small></summary>' +
      '<label>Frase corta<input name="tagline" value="' + esc(pk.tagline || '') + '"></label>' +
      '<div class="row2"><label>Precio normal a mostrar (S/)<input name="regular" type="number" min="0" step="0.5" value="' + (pk.regular || '') + '" placeholder="Vacío = suma de los productos"></label>' +
      '<label>Además trae<input name="extras" value="' + esc((pk.extras || []).join(', ')) + '" placeholder="Ej. Sobre de preentreno"></label></div>' +
      '<label class="check"><input type="checkbox" name="featured"' + (pk.featured ? ' checked' : '') + '> <span>Mostrar en grande en “Promos de la semana”</span></label>' +
      '<div class="row2"><label>Etiqueta<input name="badge" maxlength="20" value="' + esc(pk.badge || '') + '" placeholder="Ej. La más pedida"></label>' +
      '<label>Color<select name="theme">' + [['gold', 'Dorado'], ['hot', 'Rojo'], ['blue', 'Azul'], ['violet', 'Morado']].map((o) => '<option value="' + o[0] + '"' + ((pk.theme || 'gold') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
      (pk.image && !pk.group ? '<label class="check"><input type="checkbox" name="noimg"> <span>Quitar el flyer y mostrar las fotos de los productos</span></label>' : '') + '</details>' +
      '<div class="bar"><button class="btn btn--gold btn--sm">' + (id ? 'Guardar cambios' : 'Publicar promo') + '</button><button type="button" class="tbtn" data-close>Cancelar</button></div></form>' +
      (id ? '<div class="bar pk-more">' + (pk.group ? '<button class="tbtn" id="pkdup">Duplicar</button>' : '') + '<button class="tbtn tbtn--danger" id="pkdel">Eliminar promo</button></div>' : ''));
    if ($('#pkdup')) $('#pkdup').addEventListener('click', () => editPack(null, M.pack(id)));
    if ($('#pkdel')) $('#pkdel').addEventListener('click', () => delPack(id));
    let items = pk.items.slice(), img = null;
    if ($('#pkimgf')) $('#pkimgf').addEventListener('change', async (e) => { const fl = e.target.files[0]; if (!fl) return; try { img = await fileToDataURL(fl, 1500); const im = $('#pkimg'); im.src = img; im.hidden = false; $('#pkimgt').textContent = 'Listo. Toca para cambiarlo'; } catch (er) { toast('No se pudo leer la imagen'); } });
    const draw = () => {
      const reg = items.reduce((s, x) => s + (M.product(x) ? M.product(x).price : 0), 0);
      $('#pkitems').innerHTML = (items.length ? items.map((x, i) => { const p = M.product(x); return '<div class="reward" style="margin-bottom:6px"><span>' + esc(p ? p.name + ' · ' + p.detail : x) + '</span><button type="button" class="tbtn tbtn--danger" data-rmi="' + i + '">Quitar</button></div>'; }).join('') + '<p class="fine">Por separado cuestan <b>' + money(reg) + '</b></p>' : '<p class="fine">Elige al menos 2 productos.</p>');
    };
    draw();
    $('#pkadd').addEventListener('change', (e) => { if (e.target.value) { items.push(e.target.value); e.target.value = ''; draw(); } });
    $('#pkitems').addEventListener('click', (e) => { const b = e.target.closest('[data-rmi]'); if (b) { items.splice(Number(b.dataset.rmi), 1); draw(); } });
    $('#pkform').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; if (f.dataset.busy) return;
      if (items.length < 2) { toast('Una promo necesita al menos 2 productos'); return; }
      const dates = readDates(f); if (!dates) return;
      f.dataset.busy = '1';
      if (img) { try { img = await M.uploadImage(img, 'promo'); } catch (er) { delete f.dataset.busy; toast(er.message); return; } }
      if (id) { pk = M.pack(id); if (!pk) { delete f.dataset.busy; toast('Otra persona eliminó esta promo'); return; } }
      if (M.has13()) setDates(pk, dates);
      pk.regular = Math.max(0, Number(f.regular.value) || 0); if (!pk.regular) delete pk.regular;
      pk.extras = f.extras.value.split(',').map((s) => s.trim()).filter(Boolean); if (!pk.extras.length) delete pk.extras;
      if (img) pk.image = img; else if (f.noimg && f.noimg.checked) delete pk.image;
      pk.badge = f.badge.value.trim(); pk.theme = f.theme.value; pk.featured = f.featured.checked;
      pk.name = f.name.value.trim(); pk.tagline = f.tagline.value.trim(); pk.items = items; pk.price = Number(f.price.value) || 0; pk.gift = f.gift.value.trim();
      if (!id) { pk.id = M.uid('pk-').toLowerCase(); const at = src ? db().packs.findIndex((x) => x.id === src.id) + 1 : 0; db().packs.splice(at, 0, pk); }
      M.save(); closeModal(); rerender(); toast(id ? 'Cambios guardados ✓' : 'Promo publicada ✓');
    });
  }

  // ================= RULETA =================
  views.ruleta = function () {
    const prizes = db().prizes;
    const total = prizes.reduce((s, z) => s + (Number(z.weight) || 0), 0) || 1;
    main().innerHTML = '<div class="ph"><div><h2>Ruleta</h2><p>Configura premios y probabilidad. El giro se activa cuando marcas el pedido como pagado: uno por pedido. Cada premio se canjea una sola vez.</p></div></div>' +
      '<div class="panel"><h3>Premios</h3><div class="prz prz--head"><span>Color</span><span>Texto en la ruleta</span><span>Tipo</span><span>Valor</span><span>Peso</span><span></span></div>' +
      '<div id="przList">' + prizes.map((z, i) => '<div class="prz" data-i="' + i + '">' +
        '<input type="color" data-k="color" value="' + esc(z.color || '#1B1B1F') + '">' +
        '<input data-k="label" value="' + esc(z.label) + '" maxlength="22">' +
        '<select data-k="type">' + [['pct', '% de descuento'], ['amt', 'S/ de descuento'], ['gift', 'Regalo'], ['ship', 'Delivery gratis'], ['none', 'Sin premio (perdiste)']].concat(M.has05() || z.type === 'retry' ? [['retry', 'Vuelve a intentarlo']] : []).map((o) => '<option value="' + o[0] + '"' + (z.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
        '<input data-k="value" value="' + esc(z.value) + '"' + (['ship', 'none', 'retry'].includes(z.type) ? ' disabled' : '') + ' placeholder="' + (z.type === 'gift' ? 'Ej. Shaker MQG' : 'Número') + '">' +
        '<div><input data-k="weight" type="number" min="0" value="' + z.weight + '"><span class="chance">' + Math.round((Number(z.weight) || 0) / total * 1000) / 10 + '%</span></div>' +
        '<button class="tbtn tbtn--danger" data-rmz aria-label="Quitar">✕</button></div>').join('') + '</div>' +
      '<div class="bar" style="margin-top:14px"><button class="tbtn" data-addz>+ Agregar premio</button><button class="tbtn tbtn--gold" data-savez>Guardar ruleta</button></div>' +
      '<p class="fine">El “peso” define la probabilidad: a más peso, más sale. Todos los segmentos se ven del mismo tamaño en la ruleta. “Sin premio” gasta el giro y no regala nada: súbele el peso para regalar menos. “Vuelve a intentarlo” no gasta el giro: el cliente gira otra vez (máximo 3 veces por pedido).</p></div>' +
      '<div class="panel"><h3>¿Quién ganó y qué falta entregar?</h3><p class="fine">Todos los premios ganados están en la pestaña Premios.</p><button class="tbtn" data-goprem>Ver premios</button></div>';
  };
  function readPrizes() {
    return $$('#przList .prz').map((row) => {
      const g = (k) => row.querySelector('[data-k="' + k + '"]').value;
      const type = g('type');
      return { id: db().prizes[Number(row.dataset.i)] ? db().prizes[Number(row.dataset.i)].id : M.uid('z'), color: g('color'), label: g('label').trim() || 'Premio', type, value: type === 'gift' ? g('value').trim() : Number(g('value')) || 0, weight: Math.max(0, Number(g('weight')) || 0) };
    });
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || tab !== 'ruleta') return;
    if (t.matches('[data-addz]')) { db().prizes = readPrizes(); db().prizes.push({ id: M.uid('z'), label: 'Nuevo premio', type: 'pct', value: 5, weight: 5, color: '#2D6BFF' }); views.ruleta(); }
    else if (t.matches('[data-rmz]')) { const list = readPrizes(); if (list.length <= 2) { toast('La ruleta necesita al menos 2 premios'); return; } list.splice(Number(t.closest('.prz').dataset.i), 1); db().prizes = list; views.ruleta(); }
    else if (t.matches('[data-savez]')) {
      const list = readPrizes();
      if (!list.some((z) => z.weight > 0)) { toast('Al menos un premio debe tener peso mayor a 0'); return; }
      const bad = list.find((z) => z.type === 'gift' && !z.value); if (bad) { toast('Escribe qué regalo es “' + bad.label + '”'); return; }
      db().prizes = list; M.save(); views.ruleta(); toast('Ruleta guardada ✓');
    } else if (t.matches('[data-goprem]')) show('premios');
  });
  document.addEventListener('change', (e) => {
    if (tab !== 'ruleta') return;
    const s = e.target.closest('.prz [data-k="type"]'); if (s) { const v = s.closest('.prz').querySelector('[data-k="value"]'); v.disabled = ['ship', 'none', 'retry'].includes(s.value); v.placeholder = s.value === 'gift' ? 'Ej. Shaker MQG' : 'Número'; }
  });

  // ================= PREMIOS =================
  const pr = { st: 'espera', sede: '', q: '' };
  const RW = {};      // premios dibujados en pantalla, para entregarlos desde cualquier lista
  const orderSede = (r) => { const o = db().orders.find((x) => x.id === r.orderId); return o ? o.sede : r.redeemedSede || ''; };
  const winText = (r) => 'Hola' + (r.name ? ' ' + r.name.trim().split(' ')[0] : '') + ', en Suplementos MQG tienes un premio de la ruleta esperándote: ' + M.prizeText(r.prize) + ' (código ' + r.code + '). Lo usas en tu próxima compra: ' + SHOP;
  function rwPill(r) {
    const k = M.rewardState(r);
    return k === 'espera' ? '<span class="pill pill--warn">En espera</span>' : k === 'pedido' ? '<span class="pill pill--blue">Va en ' + esc(r.redeemedOrder) + '</span>' : k === 'anulado' ? '<span class="pill pill--bad">Anulado</span>' : '<span class="pill pill--ok">Entregado</span>';
  }
  function rwInfo(r) {
    const k = M.rewardState(r);
    if (k === 'pedido') return 'Se marca entregado solo cuando ese pedido pase a pagado';
    if (k === 'anulado') return 'Se canceló el pedido que lo ganó';
    if (k !== 'entregado') return '';
    return [r.redeemedAt ? fmtDate(r.redeemedAt) : '', r.redeemedOrder && r.redeemedOrder !== 'tienda' ? 'con ' + r.redeemedOrder : r.redeemedSede ? 'en ' + sedeName(r.redeemedSede) : 'en tienda', r.redeemedBy ? 'por ' + r.redeemedBy : ''].filter(Boolean).join(' · ');
  }
  function premList() {
    const q = norm(pr.q);
    return db().rewards.filter((r) => (!pr.sede || orderSede(r) === pr.sede) && (!q || norm([r.name, r.phone, r.code, r.orderId, M.prizeText(r.prize)].join(' ')).includes(q)));
  }
  function premRows() {
    const all = premList(), wait = (r) => ['espera', 'pedido'].includes(M.rewardState(r)), done = (r) => M.rewardState(r) === 'entregado';
    let list = pr.st === 'espera' ? all.filter(wait) : pr.st === 'entregado' ? all.filter(done).slice().sort((a, b) => String(b.redeemedAt || '').localeCompare(String(a.redeemedAt || ''))) : all;
    const box = $('#prBox'); if (!box) return;
    $$('[data-prst]').forEach((b) => { const k = b.dataset.prst; b.setAttribute('aria-pressed', String(k === pr.st)); b.querySelector('i').textContent = k === 'espera' ? all.filter(wait).length : k === 'entregado' ? all.filter(done).length : all.length; });
    // qué tener listo: cuántos regalos faltan entregar de cada uno
    const g = {}; if (pr.st === 'espera') list.filter((r) => r.prize.type === 'gift').forEach((r) => { const t = M.prizeText(r.prize); g[t] = (g[t] || 0) + 1; });
    const ready = Object.keys(g).map((t) => '<b>' + g[t] + '</b> × ' + esc(t)).join(' · ');
    box.innerHTML = (ready ? '<p class="note">Regalos por entregar: ' + ready + '</p>' : '') +
      (list.length ? '<div class="prw">' + list.slice(0, 300).map((r) => { RW[r.id] = r; const k = M.rewardState(r), sd = orderSede(r); return '<article class="prw__r" data-k="' + k + '"><div class="prw__p"><b>' + esc(M.prizeText(r.prize)) + '</b><code>' + esc(r.code) + '</code></div>' +
        '<div class="prw__c"><b>' + esc(r.name || 'Sin nombre') + '</b><small>' + esc(r.phone) + ' · ganó el ' + fmtDate(r.createdAt) + (sd ? ' · ' + esc(sedeName(sd)) : '') + ' · ' + esc(r.orderId || '') + '</small></div>' +
        '<div class="prw__s">' + rwPill(r) + '<small>' + esc(rwInfo(r)) + '</small></div>' +
        '<div class="prw__a">' + (k === 'espera' ? '<button class="tbtn tbtn--gold" data-deliver="' + esc(r.id) + '">Marcar entregado</button><a class="tbtn tbtn--a" target="_blank" rel="noopener" href="' + esc(wa(r.phone, winText(r))) + '">Avisar</a>'
          : M.isOwner() && (k === 'anulado' || (k === 'entregado' && (!r.redeemedOrder || r.redeemedOrder === 'tienda'))) ? '<button class="tbtn" data-undeliver="' + esc(r.id) + '">Volver a espera</button>' : '') + '</div></article>'; }).join('') + '</div>' + (list.length > 300 ? '<p class="fine">Se muestran los 300 más recientes. Usa el buscador para ver otros.</p>' : '')
        : '<div class="panel"><p class="fine">' + (pr.q || pr.sede ? 'No hay premios con ese filtro.' : pr.st === 'espera' ? 'No hay premios por entregar.' : pr.st === 'entregado' ? 'Todavía no se entregó ningún premio.' : 'Aún no se ha girado la ruleta.') + '</p></div>');
  }
  views.premios = function () {
    const many = SEDES.filter(M.canSede).length > 1, btn = (k, t) => '<button type="button" class="tbtn" data-prst="' + k + '">' + t + ' <i></i></button>';
    main().innerHTML = '<div class="ph"><div><h2>Premios</h2><p>Quién ganó en la ruleta, qué ganó y si ya se le entregó.</p></div>' +
      '<form class="bar" id="prf"><input name="q" type="search" placeholder="Buscar cliente, celular o código" value="' + esc(pr.q) + '">' + (many ? '<select name="sede"><option value="">Ambas sedes</option>' + SEDES.map((k) => '<option value="' + k + '"' + (pr.sede === k ? ' selected' : '') + '>' + esc(sedeName(k)) + '</option>').join('') + '</select>' : '') +
      (M.isOwner() ? '<button type="button" class="tbtn" data-xls="premios">Descargar Excel</button>' : '') + '</form></div>' +
      (M.online && !M.has14() && !M.isOwner() ? '<div class="note note--warn">Esta lista se activa cuando el dueño ejecute el archivo 14 en Supabase. Mientras tanto, busca al cliente en “Consultar cliente”.</div>' : '') +
      '<div class="tabs2">' + btn('espera', 'En espera') + btn('entregado', 'Entregados') + btn('todos', 'Todos') + '</div><div id="prBox"></div>';
    const f = $('#prf'); f.addEventListener('submit', (e) => e.preventDefault());
    f.q.addEventListener('input', () => { pr.q = f.q.value; premRows(); }); if (f.sede) f.sede.addEventListener('change', () => { pr.sede = f.sede.value; premRows(); });
    premRows();
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-prst], [data-deliver], [data-undeliver]'); if (!t) return;
    if (t.dataset.prst) { pr.st = t.dataset.prst; premRows(); return; }
    const r = RW[t.dataset.deliver || t.dataset.undeliver]; if (!r) return;
    const give = !!t.dataset.deliver, mine = SEDES.filter(M.canSede), gift = r.prize.type === 'gift';
    openModal('<h3>' + (give ? 'Entregar premio' : '¿Volver a espera?') + '</h3><div class="codebox"><div><small>' + esc((r.name || 'Cliente') + ' · ' + r.phone) + '</small><b>' + esc(M.prizeText(r.prize)) + '</b></div><code>' + esc(r.code || '') + '</code></div>' +
      '<p>' + (give ? (gift ? 'Márcalo cuando ya se lo diste en la mano.' : 'Márcalo cuando ya se lo aplicaste en una compra.') + ' Después ya no se podrá usar en la web.' : 'El premio vuelve a estar disponible para el cliente.') + '</p>' +
      '<form class="form" id="dvf">' + (give && mine.length > 1 ? '<label>Sede donde se entregó<select name="sede" required><option value="">Elegir…</option>' + mine.map((k) => '<option value="' + k + '">' + esc(sedeName(k)) + '</option>').join('') + '</select></label>' : '') +
      '<div class="bar"><button class="btn btn--gold btn--sm">' + (give ? 'Sí, ya lo entregué' : 'Volver a espera') + '</button><button type="button" class="tbtn" data-close>Cancelar</button></div></form>');
    $('#dvf').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const f = ev.target; if (f.dataset.busy) return; f.dataset.busy = '1';
      try { await M.setReward(r.id, give ? 'entregado' : 'espera', give ? (f.sede ? f.sede.value : mine[0]) : ''); closeModal(); toast(give ? 'Premio entregado ✓' : 'El premio volvió a espera'); rerender(); badge(); }
      catch (er) { delete f.dataset.busy; toast(er.message); }
    });
  });

  // ================= PEDIDOS =================
  let of = { status: '', sede: '' };
  views.pedidos = function () {
    const list = db().orders.filter((o) => M.canSede(o.sede) && (!of.status || o.status === of.status) && (!of.sede || o.sede === of.sede));
    main().innerHTML = '<div class="ph"><div><h2>Pedidos</h2><p>' + plural(db().orders.filter((o) => M.canSede(o.sede)).length, 'pedido') + ' en total. Cuando el cliente pague, márcalo como <b>pagado</b>: recién ahí gana su sello y su giro de ruleta. Al cancelar, vuelve el stock y se anula el premio que ganó.</p></div>' +
      '<div class="bar"><select id="ofs"><option value="">Todos los estados</option>' + stOpts(of.status) + '</select>' +
      (SEDES.filter(M.canSede).length > 1 ? '<select id="ofd"><option value="">Ambas sedes</option>' + SEDES.map((k) => '<option value="' + k + '"' + (of.sede === k ? ' selected' : '') + '>' + esc(sedeName(k)) + '</option>').join('') + '</select>' : '') +
      '<button class="tbtn tbtn--gold" data-instore>+ Venta en tienda</button>' + (M.isOwner() ? '<button class="tbtn" data-xls="orders">Descargar Excel</button>' : '') + '</div></div>' +
      ordersTable(list, false);
    $('#ofs').addEventListener('change', (e) => { of.status = e.target.value; views.pedidos(); });
    if ($('#ofd')) $('#ofd').addEventListener('change', (e) => { of.sede = e.target.value; views.pedidos(); });
  };
  // ================= CAJA =================
  const cj = { per: 'hoy', day: '', sede: '', open: '', count: '', key: '' };
  const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const longDay = (iso) => Number(iso.slice(8)) + ' de ' + MESES[Number(iso.slice(5, 7)) - 1] + ' de ' + iso.slice(0, 4);
  const shortDay = (iso) => iso.slice(8) + '/' + iso.slice(5, 7);
  function cjRange() {
    const t = M.todayPE(), r = { hoy: [t, t], ayer: [addDays(t, -1), addDays(t, -1)], semana: [addDays(t, -6), t], mes: [t.slice(0, 8) + '01', t], dia: [cj.day || t, cj.day || t] }[cj.per];
    return { from: r[0], to: r[1], one: r[0] === r[1], text: r[0] === r[1] ? longDay(r[0]) : 'del ' + longDay(r[0]) + ' al ' + longDay(r[1]) };
  }
  // barras: una sola medida, un solo color; el monto va escrito al lado
  function hbars(list, name) {
    const max = Math.max.apply(null, list.map((g) => g.total).concat(1)), sum = list.reduce((s, g) => s + g.total, 0) || 1;
    return list.length ? '<ul class="hb">' + list.map((g) => { const tip = plural(g.n, 'venta') + ' · ' + Math.round(g.total / sum * 100) + '% del total'; return '<li tabindex="0" data-tip="' + esc(tip) + '"><span>' + esc(name ? name(g.k) : g.k) + '</span><b>' + money(g.total) + '</b><i><u style="width:' + (g.total / max * 100).toFixed(1) + '%"></u></i></li>'; }).join('') + '</ul>' : '<p class="fine">Sin ventas.</p>';
  }
  function dayCols(days) {
    const max = Math.max.apply(null, days.map((g) => g.total).concat(1)), top = days.findIndex((g) => g.total === max), step = Math.ceil(days.length / 8);
    return '<div class="vb" role="img" aria-label="Cobrado por día">' + days.map((g, i) => '<div class="vb__c" tabindex="0" data-tip="' + esc(shortDay(g.k) + ': ' + money(g.total) + ' · ' + plural(g.n, 'venta')) + '"><div>' + (i === top && g.total ? '<b>' + money(g.total) + '</b>' : '') + '<u style="height:' + (g.total / max * 100).toFixed(1) + '%"></u></div><small>' + (i % step === 0 ? shortDay(g.k) : '&nbsp;') + '</small></div>').join('') + '</div>';
  }
  function cjCount(c, sede) {
    const num = (v) => (String(v).trim() === '' || isNaN(Number(String(v).replace(',', '.'))) ? null : Number(String(v).replace(',', '.')));
    const a = num(cj.open) || 0, b = num(cj.count), must = a + c.efectivo, el = $('#cjOut'); if (!el) return;
    const diff = b == null ? null : Math.round((b - must) * 100) / 100, coe = c.byPay.find((g) => /contra entrega/i.test(g.k));
    el.innerHTML = '<p>Debería haber <b>' + money(must) + '</b> en efectivo' + (a ? ' (' + money(a) + ' de inicio + ' + money(c.efectivo) + ' de ventas)' : '') + '.</p>' +
      (diff == null ? '' : '<p><span class="pill ' + (diff === 0 ? 'pill--ok">Cuadra ✓' : diff < 0 ? 'pill--bad">Faltan ' + money(-diff) : 'pill--warn">Sobran ' + money(diff)) + '</span></p>') +
      (coe ? '<p class="fine">Además hay ' + money(coe.total) + ' de “Contra entrega”. Si te lo pagaron en efectivo, súmalo.</p>' : '');
  }
  views.caja = function () {
    const mine = SEDES.filter(M.canSede), own = M.isOwner(), r = cjRange(), sede = mine.length === 1 ? mine[0] : cj.sede, c = M.cash({ from: r.from, to: r.to, sede });
    const key = r.from + r.to + sede; if (cj.key !== key) { cj.key = key; cj.open = ''; cj.count = ''; }
    const pers = [['hoy', 'Hoy'], ['ayer', 'Ayer']].concat(own ? [['semana', 'Últimos 7 días'], ['mes', 'Este mes']] : []);
    main().innerHTML = '<div class="ph"><div><h2>Caja</h2><p>Lo que ya se cobró ' + (r.one ? 'el ' : '') + esc(r.text) + (sede ? ' en ' + esc(sedeName(sede)) : '') + '.</p></div>' +
      '<div class="bar">' + (mine.length > 1 ? '<select id="cjs" aria-label="Sede"><option value="">Ambas sedes</option>' + mine.map((k) => '<option value="' + k + '"' + (k === cj.sede ? ' selected' : '') + '>' + esc(sedeName(k)) + '</option>').join('') + '</select>' : '') +
      (own ? '<button class="tbtn tbtn--gold" data-xls="caja">Descargar Excel</button>' : '') + '</div></div>' +
      '<div class="tabs2">' + pers.map(([k, l]) => '<button type="button" class="tbtn" data-cjp="' + k + '" aria-pressed="' + (cj.per === k) + '">' + l + '</button>').join('') + (own ? '<label class="cjday">Otro día <input type="date" id="cjd" max="' + M.todayPE() + '" value="' + (cj.per === 'dia' ? esc(cj.day) : '') + '"></label>' : '') + '</div>' +
      (M.online && !M.has15() ? '<div class="note note--warn">' + (own ? 'Falta ejecutar el archivo 15_caja.sql en Supabase. ' : '') + 'Por ahora, los pedidos de la web se cuentan el día en que se hicieron, no el día en que se pagaron.</div>' : '') +
      '<div class="kpis">' + kpi('Total cobrado', money(c.total), c.delivery ? 'incluye ' + money(c.delivery) + ' de delivery' : plural(c.n, 'venta')) + kpi('Ventas', c.n, c.n ? 'promedio ' + money(Math.round(c.total / c.n * 100) / 100) : 'todavía ninguna') + kpi('En efectivo', money(c.efectivo), 'lo demás fue por otros medios') +
      kpi('Por cobrar', money(c.dueTotal), plural(c.due, 'pedido') + ' sin pagar, de cualquier día') + '</div>' +
      (r.one ? '' : '<div class="panel"><h3>Por día</h3>' + dayCols(c.days) + '</div>') +
      '<div class="grid2"><div class="panel"><h3>Por forma de pago</h3>' + hbars(c.byPay) + '</div>' +
      (!sede ? '<div class="panel"><h3>Por sede</h3>' + hbars(c.bySede, sedeName) + '</div>' : '') +
      (own ? '<div class="panel"><h3>Por vendedor</h3>' + hbars(c.bySeller) + '</div>' : '') +
      (r.one ? '<div class="panel"><h3>Cuadrar el efectivo</h3>' + (!sede ? '<p class="fine">Elige una sede arriba: cada una tiene su propia caja.</p>' : '<form class="form" id="cjf"><div class="row2"><label>Con cuánto abriste (S/)<input name="open" inputmode="decimal" maxlength="9" value="' + esc(cj.open) + '" placeholder="0"></label><label>Cuánto contaste ahora (S/)<input name="count" inputmode="decimal" maxlength="9" value="' + esc(cj.count) + '"></label></div></form><div id="cjOut"></div><p class="fine">Es solo para contar: estos dos montos no se guardan.</p>') + '</div>' : '') + '</div>' +
      '<h3 class="sub">Ventas cobradas</h3><div class="tbl-wrap"><table><thead><tr><th>' + (r.one ? 'Hora' : 'Fecha') + '</th><th>Cliente</th><th>Qué llevó</th><th>Pago</th><th>Sede</th>' + (own ? '<th>Vendedor</th>' : '') + '<th class="n">Total</th></tr></thead><tbody>' +
      (c.list.length ? c.list.slice(0, 300).map((o) => { const at = M.paidAt(o); return '<tr><td>' + esc(r.one ? new Date(at).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : fmtDate(at)) + '</td><td class="pname"><b>' + esc(o.customer.name) + '</b><small>' + esc(o.id) + ' · ' + (o.mode === 'tienda' ? 'en tienda' : 'por la web') + '</small></td><td>' + esc(o.items.map((i) => i.qty + '× ' + i.name + (i.detail && i.kind !== 'pack' ? ' ' + i.detail : '')).join(', ')) + '</td><td>' + esc(o.payment || 'Sin anotar') + '</td><td>' + esc(sedeName(o.sede)) + '</td>' + (own ? '<td><small class="muted">' + esc(M.paidBy(o) || 'Sin registrar') + '</small></td>' : '') + '<td class="n"><b>' + money(o.total) + '</b></td></tr>'; }).join('')
        : '<tr><td colspan="7" class="empty-row">No hay ventas cobradas en estas fechas.</td></tr>') + '</tbody></table></div>' + (c.list.length > 300 ? '<p class="fine">Se muestran las 300 más recientes. En el Excel están todas.</p>' : '');
    if ($('#cjs')) $('#cjs').addEventListener('change', (e) => { cj.sede = e.target.value; views.caja(); });
    if ($('#cjd')) $('#cjd').addEventListener('change', (e) => { if (!/^20\d\d-\d\d-\d\d$/.test(e.target.value)) return; cj.per = 'dia'; cj.day = e.target.value; views.caja(); });
    const fm = $('#cjf'); if (fm) { fm.addEventListener('submit', (e) => e.preventDefault()); fm.addEventListener('input', () => { cj.open = fm.open.value; cj.count = fm.count.value; cjCount(c, sede); }); cjCount(c, sede); }
  };
  document.addEventListener('click', (e) => { const t = e.target.closest('[data-cjp]'); if (t) { cj.per = t.dataset.cjp; views.caja(); } });

  // avisa si el nombre o la dirección de un pedido sin entregar ya existe con otro celular
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function sameAs(o) {
    if (o.status === 'cancelado' || o.status === 'entregado') return '';
    const n = norm(o.customer.name), a = norm(o.address);
    const other = (test) => { const x = db().orders.find((y) => y.customer.phone !== o.customer.phone && y.status !== 'cancelado' && test(y)); return x ? x.customer.phone : ''; };
    const byA = a.length >= 6 && /\d/.test(a) ? other((y) => norm(y.address) === a) : '';
    const byN = n.includes(' ') ? other((y) => norm(y.customer.name) === n) : '';
    if (!byA && !byN) return '';
    return (byA && byN && byA === byN ? 'Mismo nombre y dirección' : byA ? 'Misma dirección' : 'Mismo nombre') + ' que ' + (byA || byN);
  }
  const dup = (o) => { const d = sameAs(o), w = o.status === 'cancelado' || o.status === 'entregado' ? '' : o.dniWarn;
    return (d ? '<span class="dup" title="Puede ser la misma persona con otro celular. Revísalo antes de confirmar el descuento.">⚠ ' + esc(d) + '</span>' : '') +
      (w ? '<span class="dup" title="Revisa su DNI antes de marcarlo como pagado.">⚠ ' + esc(w) + '</span>' : ''); };
  const spinText = (o) => 'Hola' + (o.customer.name ? ' ' + o.customer.name.trim().split(' ')[0] : '') + ', ¡gracias por tu compra en Suplementos MQG! Ya puedes girar la ruleta con tu código ' + o.id + ' y este celular: ' + SHOP + '#ruleta';
  function ordersTable(list, compact) {
    const won = {}; if (!compact) db().rewards.forEach((r) => { won[r.orderId] = r; });
    return '<div class="tbl-wrap"><table><thead><tr><th>Código</th><th>Fecha</th><th>Cliente</th><th>Sede</th>' + (compact ? '' : '<th>Entrega</th><th>Pago</th><th>Detalle</th>') + '<th class="n">Total</th><th>Estado</th>' + (compact ? '' : '<th></th>') + '</tr></thead><tbody>' +
      (list.length ? list.map((o) => '<tr><td><b>' + esc(o.id) + '</b>' + (o.channel === 'tienda' ? '<br><span class="pill">Tienda</span>' : '') + '</td><td>' + fmtDate(o.date) + '</td>' +
        '<td class="pname"><b>' + esc(o.customer.name) + '</b><small>' + esc(o.customer.phone) + (o.customer.dni ? ' · DNI ' + esc(o.customer.dni) : '') + ' · compra N° ' + (o.purchaseNumber || '—') + '</small>' + (compact ? '' : dup(o)) + '</td><td>' + esc(sedeName(o.sede)) + '</td>' +
        (compact ? '' : '<td>' + (o.mode === 'recojo' ? 'Recojo' : o.mode === 'tienda' ? 'En tienda' : 'Delivery<br><small class="muted">' + esc(o.address) + '</small>') + '</td><td>' + esc(o.payment) + '</td>' +
          '<td><ul class="items-list">' + o.items.map((it) => '<li>' + it.qty + '× ' + esc(it.name) + (it.detail && it.kind !== 'pack' ? ' <small class="muted">' + esc(it.detail) + '</small>' : '') + (it.kind === 'combo' && it.gift ? ' <small class="muted">(regalo: ' + esc(it.gift) + ')</small>' : '') + '</li>').join('') + (o.gifts.length ? '<li>🎁 ' + esc(o.gifts.join(', ')) + '</li>' : '') + o.discounts.map((d) => '<li style="color:var(--ok)">' + esc(d.label) + '</li>').join('') + (o.notes ? '<li class="muted">Nota: ' + esc(o.notes) + '</li>' : '') + '</ul>' + (won[o.id] ? '<div class="won"><small>Ganó en la ruleta</small><b>' + esc(M.prizeText(won[o.id].prize)) + '</b> ' + rwPill(won[o.id]) + '</div>' : o.spinResult === 'none' ? '<div class="won"><small>Giró la ruleta: sin premio</small></div>' : '') + '</td>') +
        '<td class="n"><b>' + money(o.total) + '</b></td>' +
        '<td>' + (compact ? '<span class="pill ' + STATUS[o.status] + '">' + stl(o.status) + '</span>' : '<select class="cell-in w" style="width:130px;text-align:left" data-ost="' + esc(o.id) + '">' + stOpts(o.status) + '</select>' + (M.isOwner() && (o.updatedBy || o.createdBy) ? '<br><small class="muted">por ' + esc(o.updatedBy || o.createdBy) + '</small>' : '')) + '</td>' +
        (compact ? '' : '<td><a class="tbtn tbtn--a" target="_blank" rel="noopener" href="' + esc(wa(o.customer.phone, o.status === 'entregado' && !o.spinUsed ? spinText(o) : '')) + '">' + (o.status === 'entregado' && !o.spinUsed ? 'Enviar giro' : 'WhatsApp') + '</a></td>') + '</tr>').join('')
        : '<tr><td colspan="10" class="empty-row">Aún no hay pedidos.</td></tr>') +
      '</tbody></table></div>';
  }
  document.addEventListener('change', (e) => {
    const s = e.target.closest('[data-ost]'); if (!s) return;
    if (s.value === 'cancelado' && !confirm('¿Cancelar el pedido ' + s.dataset.ost + '? Se devolverá el stock a la sede y se anulará el premio de ruleta que ganó con este pedido.')) { rerender(); return; }
    s.disabled = true;
    Promise.resolve(M.setOrderStatus(s.dataset.ost, s.value)).then((r) => { if (r && r.notice) alert(r.notice); toast(s.value === 'entregado' ? 'Pagado ✓ Ganó su sello y ya puede girar la ruleta' : 'Estado actualizado'); rerender(); }).catch((er) => { toast(er.message); rerender(); });
  });

  // venta presencial: productos del catálogo con el stock de la sede (suma a la tarjeta y habilita un giro)
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-instore]'); if (!t) return;
    const mine = SEDES.filter(M.canSede), free = M.stockFree();
    let last = ''; try { last = localStorage.getItem('mqg_venta_sede') || ''; } catch (er) { /* sin memoria */ }
    const v = { items: [], sede: mine.includes(last) ? last : mine[0], c: null, smart: null, card: true, reward: '', dirty: false };
    openModal('<h3>Venta en tienda</h3><p>Suma un sello (compras desde ' + money(M.stampMin()) + ') y habilita un giro de ruleta.</p><form class="form sale" id="isf" autocomplete="off">' +
      '<section class="sale__l"><div class="sale__h"><b>¿Qué lleva?</b>' + (mine.length > 1 ? '<select name="sede" aria-label="Sede">' + mine.map((k) => '<option value="' + k + '"' + (k === v.sede ? ' selected' : '') + '>Stock de ' + esc(sedeName(k)) + '</option>').join('') + '</select>' : '<span class="muted">Stock de ' + esc(sedeName(v.sede)) + '</span>') + '</div>' +
      '<div class="sale__f"><input id="isq" type="search" placeholder="Escribe un producto o promo" aria-label="Buscar producto o promo"><select id="iscat" aria-label="Categoría"><option value="">Todo</option><option value="promos">Promos</option>' + M.CATS.map((c) => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('') + '</select></div>' +
      '<div class="sale__list" id="isList"></div></section>' +
      '<section class="sale__r"><div class="sale__h"><b>Lleva</b><span class="muted" id="isN"></span></div><div id="isCart"></div>' +
      '<div class="row2"><label>Celular<input name="phone" required inputmode="numeric" maxlength="12"></label><label><span>DNI <small class="muted">(opcional)</small></span><input name="dni" inputmode="numeric" maxlength="8" placeholder="8 números"></label></div>' +
      '<label>Nombre<input name="name" required maxlength="60"></label><div id="isInfo" class="fine"></div><div id="isOpt"></div>' +
      '<div class="row2"><label>Pago<select name="payment">' + ['Efectivo', 'Yape', 'Plin', 'Tarjeta', 'Transferencia'].map((p) => '<option>' + p + '</option>').join('') + '</select></label>' +
      '<label>Total cobrado (S/)<input name="total" type="number" min="0" step="0.01" required></label></div><div id="isSum" class="fine"></div>' +
      '<label><span>Nota <small class="muted">(opcional)</small></span><input name="detail" maxlength="200" placeholder="Ej. sabor, vuelto, quién recoge"></label>' +
      '<p class="form__msg err" id="isMsg" role="alert"></p><button class="btn btn--gold">Registrar venta</button></section></form>');
    const f = $('#isf'), q = $('#isq');
    const idsOf = (x) => (x.kind === 'pack' ? M.pack(x.id).items : x.kind === 'product' ? [x.id] : []);
    const used = (id) => v.items.reduce((s, x) => s + idsOf(x).filter((i) => i === id).length * x.qty, 0);
    const left = (id) => { const p = M.product(id); return p ? M.availOf(p, v.sede) - used(id) : 0; };
    // cuántas más se pueden agregar de este producto o promo
    const room = (x) => { if (x.kind === 'manual') return 99; const n = {}; idsOf(x).forEach((i) => { n[i] = (n[i] || 0) + 1; }); return Math.min(99, ...Object.keys(n).map((i) => Math.floor(left(i) / n[i]))); };
    function list() {
      const s = norm(q.value), words = s.split(' ').filter(Boolean), cat = $('#iscat').value, hit = (tx) => { const n = norm(tx); return words.every((w) => n.includes(w)); };
      const ps = cat === 'promos' ? [] : db().products.filter((p) => p.active !== false && (!cat || p.cat === cat) && hit([p.name, p.detail, p.brand, catName(p.cat)].join(' '))).map((p) => ({ kind: 'product', id: p.id, n: p.name, d: p.detail, pr: M.unitPrice(p), im: p.thumb || p.img }));
      const pk = cat && cat !== 'promos' ? [] : db().packs.filter((k) => M.packLive(k) && hit([k.name, 'promo pack combo'].concat(k.items.map((i) => (M.product(i) || {}).name)).join(' '))).map((k) => ({ kind: 'pack', id: k.id, n: k.name, d: 'Promo: ' + k.items.map((i) => (M.product(i) || {}).name).filter(Boolean).join(' + '), pr: k.price, im: (M.product(k.items[0]) || {}).thumb }));
      const all = ps.concat(pk).map((x) => Object.assign(x, { r: room(x) })).sort((a, b) => (b.r > 0) - (a.r > 0));
      $('#isList').innerHTML = all.slice(0, 60).map((x) => '<button type="button" class="srow" data-k="' + x.kind + '" data-id="' + esc(x.id) + '"' + (x.r > 0 ? '' : ' disabled') + '>' + (x.im ? '<img loading="lazy" src="' + esc(x.im) + '" alt="">' : '<i></i>') + '<span><b>' + esc(x.n) + '</b><small>' + esc(x.d || '') + '</small></span><span class="srow__p"><b>' + money(x.pr) + '</b>' +
          (free ? '<small>Disponible</small>' : x.r > 0 ? '<small class="' + (x.r <= 2 ? 'lo' : '') + '">' + (x.r === 1 ? 'Queda 1' : 'Quedan ' + x.r) + '</small>' : '<small class="no">Sin stock</small>') + '</span></button>').join('') +
        (all.length > 60 ? '<p class="fine">Hay ' + (all.length - 60) + ' más: escribe parte del nombre.</p>' : '') + (all.length ? '' : '<p class="fine">No está en el catálogo.</p>') +
        '<button type="button" class="srow srow--new" data-new><i>+</i><span><b>' + (q.value.trim() ? 'Agregar “' + esc(q.value.trim()) + '”' : 'Escribir otro producto') + '</b><small>No está en la lista: pones tú el precio</small></span></button>';
    }
    const cardOf = () => { const c = v.c; return c && !c.loyaltyOpen ? M.loyaltyAt(c.stamps) : null; };
    const rwOf = () => (v.c ? v.c.rewards.find((r) => r.id === v.reward) || null : null);
    const cartOf = () => v.items.filter((x) => x.kind !== 'manual');
    const opts = () => { const sm = M.smartOf(cartOf(), 0); return { sede: v.sede, smart: v.smart == null ? sm.matches.length > 0 : v.smart, card: v.card ? cardOf() : null, reward: rwOf(), sm }; };
    function sum() {
      const o = opts(), sq = M.storeQuote(v.items, o), l = cardOf(), can = M.has14();
      const ck = (k, on, tx, id) => '<label class="check"><input type="checkbox" data-opt="' + k + '"' + (id ? ' value="' + esc(id) + '"' : '') + (on ? ' checked' : '') + '> <span>' + tx + '</span></label>';
      $('#isOpt').innerHTML = (o.sm.off > 0 ? ck('smart', o.smart, o.sm.matches.length ? 'Forma una promo: <b>−' + money(o.sm.off) + '</b> <small class="muted">' + esc(o.sm.matches.map((m) => m.name).join(', ')) + '</small>' : 'Descuento por juntar productos: <b>−' + money(o.sm.off) + '</b> <small class="muted">(el de la web)</small>') : '') +
        (l ? ck('card', v.card, 'Tarjeta MQG, ' + l.label + ': <b>−' + l.pct + '%</b>' + (sq.subtotal < M.stampMin() ? ' <small class="muted">desde ' + money(M.stampMin()) + '</small>' : '')) : '') +
        (v.c && can ? v.c.rewards.map((r) => (r.prize.type === 'ship' ? '' : ck('reward', v.reward === r.id, 'Entregar su premio ahora: <b>' + esc(M.prizeText(r.prize)) + '</b>', r.id))).join('') : '');
      const n = v.items.reduce((s, x) => s + x.qty, 0); $('#isN').textContent = n ? plural(n, 'unidad').replace('unidads', 'unidades') : '';
      if (!v.dirty) f.total.value = v.items.length ? sq.total : '';
      const diff = Math.round(((Number(f.total.value) || 0) - sq.total) * 100) / 100;
      $('#isSum').innerHTML = !v.items.length ? 'Agrega lo que lleva y el total sale solo.' : 'Suma ' + money(sq.subtotal) + sq.discounts.map((d) => ' · ' + esc(d.label)).join('') + (sq.gifts.length ? '<br>Dale también: <b>' + esc(sq.gifts.join(', ')) + '</b>' : '') +
        (v.dirty && diff ? '<br>Cambiaste el total: ' + (diff < 0 ? 'descuento de ' : 'recargo de ') + '<b>' + money(Math.abs(diff)) + '</b>. <button type="button" class="lnk" id="isBack">Volver a ' + money(sq.total) + '</button>' : '');
      return { o, sq };
    }
    function cart() {
      $('#isCart').innerHTML = v.items.length ? v.items.map((x, i) => {
        const p = x.kind === 'pack' ? M.pack(x.id) : x.kind === 'product' ? M.product(x.id) : x, u = x.kind === 'pack' ? p.price : x.kind === 'product' ? M.unitPrice(p) : x.price;
        return '<div class="sline"><span>' + (x.kind === 'manual' ? '<input data-mn="' + i + '" maxlength="120" placeholder="Nombre del producto" aria-label="Nombre del producto" value="' + esc(x.name) + '">' : '<b>' + esc(p.name) + '</b><small>' + esc(x.kind === 'pack' ? 'Promo' + (p.gift ? ' · regalo: ' + p.gift : '') : p.detail || '') + '</small>') + '</span>' +
          (x.kind === 'manual' ? '<input class="sline__m" data-mp="' + i + '" type="number" min="0" step="0.01" placeholder="S/" aria-label="Precio" value="' + (x.price || '') + '">' : '<b class="sline__p">' + money(u * x.qty) + '</b>') +
          '<div class="qty"><button type="button" data-sq="' + i + '" data-d="-1" aria-label="Quitar uno">−</button><span>' + x.qty + '</span><button type="button" data-sq="' + i + '" data-d="1" aria-label="Agregar uno"' + (room(x) > 0 ? '' : ' disabled') + '>+</button></div></div>';
      }).join('') : '<p class="sale__e">Toca un producto de la lista para agregarlo.</p>';
    }
    const draw = () => { list(); cart(); sum(); $('#isMsg').textContent = ''; };
    const add = (kind, id) => { const x = v.items.find((y) => y.kind === kind && y.id === id); if (x) x.qty++; else v.items.push({ kind, id, qty: 1 }); draw(); };
    q.addEventListener('input', list); $('#iscat').addEventListener('change', list);
    q.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter') return; ev.preventDefault(); const b = $('#isList .srow:not([disabled])'); if (b && q.value.trim()) { b.click(); q.select(); } });
    if (f.sede) f.sede.addEventListener('change', () => {
      v.sede = f.sede.value; const over = v.items.filter((x) => room(x) < 0); try { localStorage.setItem('mqg_venta_sede', v.sede); } catch (er) { /* sin memoria */ }
      draw(); if (over.length) $('#isMsg').textContent = 'En ' + sedeName(v.sede) + ' no alcanza el stock de lo que ya agregaste.';
    });
    f.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.id) add(b.dataset.k, b.dataset.id);
      else if (b.hasAttribute('data-new')) { v.items.push({ kind: 'manual', name: q.value.trim(), price: 0, qty: 1 }); q.value = ''; draw(); const i = v.items.length - 1, el = $(v.items[i].name ? '[data-mp="' + i + '"]' : '[data-mn="' + i + '"]'); if (el) el.focus(); }
      else if (b.dataset.sq) { const x = v.items[b.dataset.sq]; x.qty += Number(b.dataset.d); if (x.qty < 1) v.items.splice(b.dataset.sq, 1); draw(); }
      else if (b.id === 'isBack') { v.dirty = false; sum(); }
    });
    f.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el.dataset.mn) v.items[el.dataset.mn].name = el.value;
      else if (el.dataset.mp) { v.items[el.dataset.mp].price = Math.max(0, Number(el.value) || 0); sum(); }
      else if (el.name === 'total') { v.dirty = el.value !== ''; sum(); }
    });
    f.addEventListener('change', (ev) => {
      const k = ev.target.dataset.opt; if (!k) return;
      if (k === 'smart') v.smart = ev.target.checked; else if (k === 'card') v.card = ev.target.checked; else v.reward = ev.target.checked ? ev.target.value : '';
      sum();
    });
    const look = async (key, fromDni) => {
      try {
        const c = await M.staffCustomer(key);
        if (!f.isConnected || (fromDni ? M.normDni(f.dni.value) !== key : M.normPhone(f.phone.value) !== c.phone)) return;
        if (c.name && !f.name.value) f.name.value = c.name;
        if (fromDni && !M.validPhone(f.phone.value)) f.phone.value = c.phone;
        if (!fromDni && c.dni && !f.dni.value) f.dni.value = c.dni;
        v.c = c; v.reward = ''; $('#isInfo').textContent = 'Tiene ' + plural(c.stamps, 'sello') + '.'; sum();
      } catch (er) { if (f.isConnected) $('#isInfo').textContent = fromDni ? 'DNI nuevo: se guardará con esta compra.' : er.message; }
    };
    const none = () => { v.c = null; v.reward = ''; $('#isInfo').textContent = ''; sum(); };
    f.phone.addEventListener('input', () => { if (M.validPhone(f.phone.value)) look(M.normPhone(f.phone.value), false); else if (v.c) none(); });
    f.dni.addEventListener('input', () => { if (M.validDni(f.dni.value)) look(M.normDni(f.dni.value), true); });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); const msg = $('#isMsg'), bad = (m) => { msg.textContent = m; };
      if (!v.items.length) return bad('Agrega al menos un producto.');
      const mm = v.items.find((x) => x.kind === 'manual' && (x.name.trim().length < 2 || !(x.price > 0))); if (mm) return bad('Escribe el nombre y el precio del producto que agregaste a mano.');
      const ov = v.items.find((x) => room(x) < 0); if (ov) return bad('No alcanza el stock en ' + sedeName(v.sede) + ': ' + (ov.kind === 'pack' ? M.pack(ov.id) : M.product(ov.id)).name + '.');
      if (!M.validPhone(f.phone.value)) return bad('Escribe un celular de 9 dígitos (empieza con 9).');
      if (f.dni.value.trim() && !M.validDni(f.dni.value)) return bad('El DNI debe tener 8 números.');
      if (f.dataset.busy) return; f.dataset.busy = '1'; bad('');
      const { o, sq } = sum(), total = Math.round((Number(f.total.value) || 0) * 100) / 100, rw = o.reward;
      let order;
      try { order = await M.storeSale({ name: f.name.value, phone: f.phone.value, sede: v.sede, total, payment: f.payment.value, detail: f.detail.value.trim(), dni: f.dni.value.trim(), items: v.items.map((x) => Object.assign({}, x, x.name ? { name: x.name.trim() } : {})), smart: o.smart, card: o.card, reward: rw }); }
      catch (er) { delete f.dataset.busy; bad(er.message); return; }
      closeModal(); rerender(); badge();
      openModal('<h3>Venta registrada · ' + money(order.total) + '</h3><p>' + esc(order.items.map((x) => x.qty + '× ' + x.name + (x.detail ? ' ' + x.detail : '')).join(', ')) + '</p>' + (sq.gifts.length ? '<p class="note">Entrégale: <b>' + esc(sq.gifts.join(', ')) + '</b></p>' : '') +
        '<p>Este es su código para girar la ruleta en la web:</p><div class="order-code">' + esc(order.id) + '</div>' +
        '<p class="fine" style="margin-top:12px">' + esc(order.customer.name) + (order.stamp === false ? ' no sumó sello: la compra mínima es ' + money(M.stampMin()) + '.' : ' sumó un sello' + (order.stamps != null ? ' y ya tiene ' + order.stamps : '') + '.') + '</p>' +
        '<div class="bar"><a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="' + esc(wa(order.customer.phone, spinText(order))) + '">Enviar código por WhatsApp</a><button class="btn btn--ghost btn--sm" data-ficha="' + esc(order.customer.phone) + '">Completar su ficha</button></div>');
    });
    draw(); q.focus();
  });

  // ================= CLIENTES =================
  let cq = '';
  views.clientes = function () {
    if (!M.isOwner()) { main().innerHTML = '<div class="ph"><div><h2>Consultar cliente</h2><p>Busca por celular o DNI para ver su Tarjeta MQG y entregar sus premios de la ruleta.</p></div></div>' + lookupHTML(); bindLookup(); return; }
    clientesOwner();
  };
  function lookupHTML() {
    return '<div class="panel lookup"><form class="bar" id="lkf"><input name="phone" inputmode="numeric" maxlength="12" placeholder="Celular (9 dígitos) o DNI (8)" value="' + esc(lk.phone) + '" required><button class="tbtn tbtn--gold">Buscar</button><button type="button" class="tbtn" data-instore>+ Venta en tienda</button></form><div id="lkr"></div></div>';
  }
  const lk = { phone: '' };
  function bindLookup() {
    const go = async (phone) => {
      const box = $('#lkr'); if (!box) return;
      if (!M.validPhone(phone) && !M.validDni(phone)) { box.innerHTML = '<p class="fine">Escribe un celular de 9 dígitos o un DNI de 8.</p>'; return; }
      lk.phone = M.validPhone(phone) ? M.normPhone(phone) : M.normDni(phone); box.innerHTML = '<p class="fine">Buscando…</p>';
      let c; try { c = await M.staffCustomer(lk.phone); } catch (er) { box.innerHTML = '<p class="form__msg err">' + esc(er.message) + '</p>'; return; }
      const l = c.loyaltyOpen ? null : M.loyaltyAt(c.stamps), p = c.profile || {};
      const others = (c.phones || []).filter((x) => x !== c.phone);
      box.innerHTML = '<div class="lookup__card"><h3>' + esc(c.name || 'Cliente sin nombre') + ' <small class="muted">' + esc(c.phone) + (c.dni ? ' · DNI ' + esc(c.dni) : '') + '</small></h3>' +
        (others.length ? '<div class="fine">También compró con: ' + others.map(esc).join(', ') + '</div>' : '') +
        '<div>' + plural(c.stamps, 'sello') + ' · ' + stampsHTML(c.stamps) + ' · ' + plural(c.purchases, 'compra') + '</div>' +
        '<div>Próxima compra: ' + (l ? '<span class="pill pill--warn">−' + l.pct + '% (' + l.label + ')</span> <span class="muted">desde ' + money(M.stampMin()) + '</span>' : '<span class="muted">' + (c.loyaltyOpen ? 'ya usa su descuento en un pedido en camino' : 'sin descuento de tarjeta') + '</span>') + '</div>' +
        (p.notes ? '<div class="note">' + esc(p.notes) + '</div>' : '') +
        '<div class="bar"><button class="tbtn" data-ficha="' + esc(c.phone) + '">Ver ficha e historial</button></div>' +
        '<div><b>Premios de ruleta en espera</b></div>' +
        (c.rewards.length ? c.rewards.map((r) => { RW[r.id] = Object.assign({ name: c.name, phone: c.phone }, r); return '<div class="rw-row"><span><b>' + esc(M.prizeText(r.prize)) + '</b><br><small class="muted">' + esc(r.code || '') + '</small></span><button class="tbtn tbtn--gold" data-deliver="' + esc(r.id) + '">Marcar entregado</button></div>'; }).join('') : '<p class="fine">No tiene premios pendientes.</p>') +
        '</div>';
    };
    $('#lkf').addEventListener('submit', (e) => { e.preventDefault(); go(e.target.phone.value); });
    if (lk.phone) go(lk.phone);
  }
  // ---------- ficha del cliente ----------
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-ficha]'); if (b) openFicha(b.dataset.ficha); });
  // código de la ruleta de una compra: listo si está pagada y no se usó
  const codeOf = (o, c) => { const full = db().orders.find((x) => x.id === o.id), used = o.spinUsed != null ? o.spinUsed : full ? !!full.spinUsed : false; return { id: o.id, phone: o.phone || c.phone, state: o.status === 'cancelado' ? 'no' : used ? 'used' : o.status === 'entregado' ? 'ok' : 'wait' }; };
  const codeLink = (k, name, label, cls) => '<a class="' + cls + '" target="_blank" rel="noopener" href="' + esc(wa(k.phone, spinText({ id: k.id, customer: { name: name || '' } }))) + '">' + label + '</a>';
  function codeBox(c, name) {
    const list = c.history.map((o) => codeOf(o, c)), ok = list.find((k) => k.state === 'ok'), wait = list.find((k) => k.state === 'wait');
    if (ok) return '<div class="codebox"><div><small>Código para girar la ruleta</small><b>' + esc(ok.id) + '</b></div>' + codeLink(ok, name, 'Enviar por WhatsApp', 'btn btn--wa btn--sm') + '</div>';
    if (wait) return '<div class="codebox"><div><small>Código ' + esc(wait.id) + '</small><span>Se activa cuando marques el pedido como pagado.</span></div></div>';
    return list.some((k) => k.state === 'used') ? '<div class="codebox"><div><small>Código de la ruleta</small><span>Ya usó el de su última compra. Con la siguiente tendrá otro.</span></div></div>' : '';
  }
  async function openFicha(phone) {
    openModal('<h3>Ficha del cliente</h3><p>Buscando…</p>');
    let c; try { c = await M.staffCustomer(phone); } catch (er) { openModal('<h3>Ficha del cliente</h3><p class="form__msg err">' + esc(er.message) + '</p>'); return; }
    const p = c.profile || {}, b = p.birthday || '';
    const others = (c.phones || []).filter((x) => x !== c.phone);
    openModal('<h3>' + esc(c.name || 'Cliente') + '</h3><p>' + esc(c.phone) + ' · ' + plural(c.stamps, 'sello') + ' ' + stampsHTML(c.stamps) + '</p>' +
      (others.length ? '<p class="fine">Sus sellos se juntan por DNI con: ' + others.map(esc).join(', ') + '</p>' : '') + codeBox(c, c.name) +
      '<form class="form" id="fif"><div class="row2"><label>Nombre<input name="name" maxlength="60" value="' + esc(c.name || '') + '"></label>' +
      '<label>DNI<input name="dni" inputmode="numeric" maxlength="8" placeholder="8 números" value="' + esc(p.dni || c.dni || '') + '"></label></div>' +
      '<div class="row2"><label>Cumpleaños<span class="bday"><select name="bd" aria-label="Día"><option value="">Día</option>' + Array.from({ length: 31 }, (_, i) => i + 1).map((d) => '<option' + (b && Number(b.slice(3)) === d ? ' selected' : '') + '>' + d + '</option>').join('') + '</select>' +
      '<select name="bm" aria-label="Mes"><option value="">Mes</option>' + MESES.map((m, i) => '<option value="' + (i + 1) + '"' + (b && Number(b.slice(0, 2)) === i + 1 ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></span></label>' +
      '<label>Objetivo<select name="goal"><option value="">Sin dato</option>' + Object.keys(GOALS).map((g) => '<option value="' + g + '"' + (p.goal === g ? ' selected' : '') + '>' + GOALS[g] + '</option>').join('') + '</select></label></div>' +
      '<label>Notas<textarea name="notes" maxlength="500" placeholder="Ej. Prefiere vainilla, entrena en la mañana">' + esc(p.notes || '') + '</textarea></label>' +
      '<label class="check"><input type="checkbox" name="consent"' + (p.consent ? ' checked' : '') + '> <span>Me dio permiso para escribirle promos y saludos por WhatsApp</span></label>' +
      '<div><button class="btn btn--gold btn--sm">Guardar ficha</button></div></form>' +
      '<h4 class="hsub">Historial</h4>' + (c.history.length ? '<ul class="hist">' + c.history.map((o) => '<li><div><b>' + fmtDate(o.date) + ' · ' + esc(sedeName(o.sede)) + '</b><small>' + esc((o.items || []).join(', ')) + '</small></div><div class="n"><b>' + money(o.total) + '</b><small>' + (o.status === 'cancelado' ? 'cancelado' : o.stamp === false ? 'sin sello' : o.status === 'entregado' ? '+1 sello' : stl(o.status)) + (o.phone && o.phone !== c.phone ? ' · ' + esc(o.phone) : '') + '</small>' + (codeOf(o, c).state === 'ok' ? codeLink(codeOf(o, c), c.name, 'Enviar código', 'tbtn tbtn--a') : codeOf(o, c).state === 'used' ? '<small>ya giró</small>' : '') + '</div></li>').join('') + '</ul>' : '<p class="fine">Sin compras' + (M.isOwner() ? '' : ' en tu sede') + '.</p>') +
      (M.isOwner() ? '<h4 class="hsub">Cambió de número</h4><form class="bar" id="mvf"><input name="to" inputmode="numeric" maxlength="12" placeholder="Celular nuevo" required><button class="tbtn">Pasar todo al nuevo</button></form><p class="fine">Pasa sus compras, sellos, premios y ficha. Si el número nuevo ya tiene compras, se suman.</p>' : ''));
    $('#fif').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; if (f.dataset.busy) return;
      const d = f.bd.value, m = f.bm.value;
      if (!!d !== !!m) { toast('Elige el día y el mes del cumpleaños'); return; }
      if (d && Number(d) > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) { toast('Ese día no existe en ' + MESES[m - 1]); return; }
      if (f.dni.value.trim() && !M.validDni(f.dni.value)) { toast('El DNI debe tener 8 números'); return; }
      f.dataset.busy = '1';
      try {
        await M.saveCustomer({ phone: c.phone, name: f.name.value.trim(), dni: M.normDni(f.dni.value), birthday: d ? String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : '', goal: f.goal.value, notes: f.notes.value.trim(), consent: f.consent.checked });
        const nm = f.name.value.trim(), box = codeBox(c, nm);
        closeModal(); toast('Ficha guardada ✓'); if (tab === 'clientes') rerender();
        // siguiente paso: mandarle su código
        if (box.includes('btn--wa')) openModal('<h3>Ficha guardada ✓</h3><p>¿Le mandas su código a ' + esc(nm || c.phone) + '?</p>' + box + '<div class="bar" style="margin-top:14px"><button class="tbtn" data-close>Ahora no</button></div>');
      } catch (er) { delete f.dataset.busy; toast(er.message); }
    });
    if ($('#mvf')) $('#mvf').addEventListener('submit', async (e) => {
      e.preventDefault(); const to = e.target.to.value; const btn = e.target.querySelector('button');
      if (!M.validPhone(to)) { toast('Escribe un celular válido de 9 dígitos'); return; }
      btn.disabled = true;
      try {
        const t2 = await M.staffCustomer(to);
        if (!confirm('¿Pasar todo de ' + c.phone + ' a ' + t2.phone + '?' + (t2.purchases ? '\n\nOjo: ' + t2.phone + ' ya es de ' + (t2.name || 'otro cliente') + ' y tiene ' + plural(t2.purchases, 'compra') + '. Se van a sumar y no se pueden separar después.' : ''))) { btn.disabled = false; return; }
        const r = await M.moveCustomer(c.phone, to);
        lk.phone = t2.phone; closeModal(); rerender(); toast('Listo: ' + plural(r.orders, 'compra') + ' en el número nuevo');
      } catch (er) { btn.disabled = false; toast(er.message); }
    });
  }

  // ---------- a quién escribirle hoy (solo clientes que dieron permiso) ----------
  function todayList() {
    const now = new Date(), day = 86400000, today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const all = M.customers(), out = [];
    all.filter((c) => c.profile.consent).forEach((c) => {
      const p = c.profile, first = c.name.split(' ')[0];
      const bdays = p.birthday ? [0, 1].map((k) => { const y = now.getFullYear() + k, mo = Number(p.birthday.slice(0, 2)) - 1; let d = new Date(y, mo, Number(p.birthday.slice(3))); if (d.getMonth() !== mo) d = new Date(y, mo, 28); return Math.round((d - today0) / day); }).filter((n) => n >= 0) : [];
      const inDays = bdays.length ? bdays[0] : 999;
      const saidToday = p.contactedAt && new Date(p.contactedAt) >= today0;
      const recent = p.contactedAt && now - new Date(p.contactedAt) < 14 * day;
      if (inDays === 0 && !saidToday) out.push({ c, o: 0, why: 'Cumple años hoy 🎂', text: '¡Feliz cumpleaños, ' + first + '! 🎉 Todo el equipo de Suplementos MQG te desea un gran día.' });
      else if (recent) return;
      else if (c.loyalty) out.push({ c, o: 1, why: 'Su próxima compra tiene −' + c.loyalty.pct + '%', text: 'Hola ' + first + ', te saluda Suplementos MQG 💪 Ya tienes −' + c.loyalty.pct + '% en tu próxima compra desde ' + money(M.stampMin()) + ' con tu Tarjeta MQG. Mira el catálogo: ' + SHOP });
      else if (now - new Date(c.last) > 45 * day) out.push({ c, o: 2, why: 'No compra hace ' + Math.floor((now - new Date(c.last)) / day) + ' días', text: 'Hola ' + first + ', te saluda Suplementos MQG 💪 ¿Ya te toca reponer tus suplementos? Aquí puedes ver el catálogo: ' + SHOP });
      if (inDays > 0 && inDays <= 7) out.push({ c, o: 3, why: 'Cumple el ' + bdayText(p.birthday) });
    });
    return { list: out.sort((a, b) => a.o - b.o), noPerm: all.filter((c) => !c.profile.consent).length };
  }
  function todayHTML() {
    const { list, noPerm } = todayList();
    return '<div class="panel"><h3>Para escribirles hoy</h3>' +
      (list.length ? '<ul class="hist">' + list.slice(0, 12).map((x) => '<li><div><b>' + esc(x.c.name) + '</b><small>' + esc(x.why) + '</small></div>' + (x.text ? '<a class="tbtn tbtn--gold tbtn--a" target="_blank" rel="noopener" data-said="' + esc(x.c.phone) + '" href="' + esc(wa(x.c.phone, x.text)) + '">Escribirle</a>' : '') + '</li>').join('') + '</ul>' + (list.length > 12 ? '<p class="fine">y ' + (list.length - 12) + ' más.</p>' : '') : '<p class="fine">Nadie por ahora. Aquí verás cumpleaños, clientes con descuento listo y quienes no compran hace más de 45 días.</p>') +
      (noPerm ? '<p class="fine">' + plural(noPerm, 'cliente') + ' sin permiso para recibir mensajes. Pregúntales en su próxima compra y márcalo en su ficha.</p>' : '') + '</div>';
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-said]'); if (!a) return;
    M.saveCustomer({ phone: a.dataset.said, contacted: true }).then(() => { if (tab === 'clientes') rerender(); }).catch((er) => toast(er.message));
  });

  function clientesOwner() {
    const st = db().settings;
    let list = M.customers();
    if (cq) list = list.filter((c) => (c.name + ' ' + c.phone + ' ' + (c.dni || '')).toLowerCase().includes(cq.toLowerCase()));
    main().innerHTML = '<div class="ph"><div><h2>Clientes y fidelización</h2><p>Tarjeta MQG: 5ta compra −' + st.loyalty5 + '%, 10ma compra −' + st.loyalty10 + '%. Suma un sello cada compra pagada desde ' + money(M.stampMin()) + '.</p></div>' +
      '<div class="bar"><input id="cq" type="search" placeholder="Buscar nombre, celular o DNI" value="' + esc(cq) + '"><button class="tbtn tbtn--gold" data-instore>+ Venta en tienda</button><button class="tbtn" data-xls="clients">Descargar Excel</button></div></div>' +
      '<div class="grid2 grid2--top">' + lookupHTML() + todayHTML() + '</div><h3 class="sub">Todos los clientes</h3>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Sede</th><th class="n">Compras</th><th>Tarjeta</th><th>Próxima compra</th><th class="n">Total</th><th>Premios</th><th>Última</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map((c) => {
        const l = c.loyalty; const rw = M.pendingRewards(c.phone);
        return '<tr><td class="pname"><b>' + esc(c.name) + '</b><small>' + esc(c.phone) + (c.dni ? ' · DNI ' + esc(c.dni) : '') + '</small></td><td>' + esc(sedeName(c.sede)) + '</td><td class="n">' + c.orders + '</td>' +
          '<td title="' + plural(c.stamps, 'sello') + '">' + stampsHTML(c.stamps) + '</td>' +
          '<td>' + (l ? '<span class="pill pill--warn">−' + l.pct + '% (' + l.label + ')</span>' : '<span class="muted">—</span>') + '</td>' +
          '<td class="n">' + money(c.spent) + '</td><td>' + (rw.length ? '<span class="pill pill--ok">' + rw.length + ' pendiente' + (rw.length > 1 ? 's' : '') + '</span>' : '<span class="muted">—</span>') + '</td>' +
          '<td>' + fmtDate(c.last) + '</td><td><button class="tbtn" data-ficha="' + esc(c.phone) + '">Ficha</button> <a class="tbtn tbtn--a" target="_blank" rel="noopener" href="' + esc(wa(c.phone)) + '">WhatsApp</a></td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty-row">Aún no hay clientes. Aparecerán con su primer pedido.</td></tr>') +
      '</tbody></table></div>' +
      '<div class="panel danger"><div><h3>Reiniciar clientes</h3><p class="fine">Deja en 0 los clientes, sus compras, sellos y premios. Úsalo para borrar las pruebas antes de empezar.</p></div><div class="bar"><button class="tbtn tbtn--danger" data-resetc' + (M.has12() ? '' : ' disabled') + '>Reiniciar clientes a 0</button><span id="undoc"></span></div>' + (M.has12() ? '' : '<p class="fine">Falta ejecutar 12_descuentos_clientes.sql en Supabase.</p>') + '</div>';
    if (M.has12()) M.lastReset().then((r) => { const u = $('#undoc'); if (u && r) u.innerHTML = '<button class="tbtn" data-undoc>Deshacer el reinicio del ' + esc(fmtDate(r.date)) + ' (' + plural(r.orders, 'compra') + ')</button>'; }).catch(() => {});
    $('#cq').addEventListener('input', (e) => { cq = e.target.value; const pos = e.target.selectionStart; views.clientes(); const i = $('#cq'); i.focus(); i.setSelectionRange(pos, pos); });
    bindLookup();
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-resetc], [data-undoc]'); if (!b) return;
    if (b.matches('[data-undoc]')) {
      openModal('<h3>¿Deshacer el reinicio?</h3><p>Vuelven los clientes, compras, sellos y premios de antes. Lo nuevo se queda.</p><div class="bar"><button class="btn btn--gold btn--sm" id="undook">Sí, recuperar</button><button class="tbtn" data-close>Cancelar</button></div>');
      $('#undook').addEventListener('click', async (ev) => { ev.target.disabled = true; try { const r = await M.undoReset(); closeModal(); rerender(); toast('Recuperado: ' + plural(r.orders, 'compra')); } catch (er) { ev.target.disabled = false; toast(er.message); } });
      return;
    }
    const n = M.customers().length, d = db();
    if (!n && !d.orders.length && !d.customers.length) { toast('Ya está en 0: no hay clientes'); return; }
    openModal('<h3>Reiniciar clientes a 0</h3><p>Se van a borrar:</p><ul class="rs"><li><b>' + n + '</b> ' + (n === 1 ? 'cliente' : 'clientes') + ' con su ficha y sus sellos</li><li><b>' + d.orders.length + '</b> ' + (d.orders.length === 1 ? 'pedido o venta' : 'pedidos y ventas') + ' (el Resumen también queda en S/ 0)</li><li><b>' + d.rewards.length + '</b> ' + (d.rewards.length === 1 ? 'premio' : 'premios') + ' de ruleta</li></ul>' +
      '<p class="fine">No se tocan: productos, precios, promos, flyers, stock, sorteo ni equipo. Queda una copia guardada para deshacerlo desde aquí mismo.</p>' +
      '<form class="form" id="rsf"><label>Para confirmar, escribe REINICIAR<input name="w" autocomplete="off" autocapitalize="characters" required></label><div class="bar"><button class="btn btn--sm btn--red" disabled>Borrar todo y empezar de 0</button><button type="button" class="tbtn" data-close>Cancelar</button></div></form>');
    const f = $('#rsf'), go = f.querySelector('.btn'), ok = () => f.w.value.trim().toUpperCase() === 'REINICIAR';
    f.w.addEventListener('input', () => { go.disabled = !ok(); }); f.w.focus();
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault(); if (!ok() || go.dataset.busy) return; go.dataset.busy = '1'; go.disabled = true; go.textContent = 'Reiniciando…';
      try { await M.resetCustomers('REINICIAR'); lk.phone = ''; cq = ''; closeModal(); rerender(); toast('Listo: clientes en 0 ✓'); }
      catch (er) { delete go.dataset.busy; go.disabled = false; go.textContent = 'Borrar todo y empezar de 0'; toast(er.message); }
    });
  });

  // ================= EQUIPO (solo dueño) =================
  views.equipo = function () {
    main().innerHTML = '<div class="ph"><div><h2>Equipo</h2><p>Quién entra al panel y qué puede hacer. <b>Dueño</b>: todo. <b>Vendedor</b>: pedidos y stock de su sede, ventas en tienda, consultar clientes y entregar premios.</p></div></div>' +
      (M.online ? '<div class="grid2"><div class="panel"><h3>Agregar o cambiar a alguien</h3>' +
        '<p class="fine">1) Crea su usuario en Supabase → Authentication → Users → Add user (correo + contraseña + Auto Confirm User). 2) Escribe aquí su correo y elige su nivel.</p>' +
        '<form class="form" id="tmf"><label>Correo<input name="email" type="email" required></label>' +
        '<label>Nivel<select name="role"><option value="vendedor">Vendedor</option><option value="dueno">Dueño (control total)</option></select></label>' +
        '<div><span class="fine">Sedes del vendedor</span><div class="checks">' + SEDES.map((k) => '<label><input type="checkbox" name="sede" value="' + k + '" checked> ' + esc(sedeName(k)) + '</label>').join('') + '</div></div>' +
        '<div><button class="btn btn--gold btn--sm">Guardar</button></div></form></div>' +
        '<div class="panel"><h3>Personas con acceso</h3><div id="tml"><p class="fine">Cargando…</p></div></div></div>'
        : '<div class="panel"><p>El equipo se administra cuando la tienda está conectada a Supabase (modo en línea). En modo demo solo hay un acceso con PIN.</p></div>');
    if (!M.online) return;
    const paint = (list) => {
      $('#tml').innerHTML = '<div class="tbl-wrap"><table><thead><tr><th>Correo</th><th>Nivel</th><th>Sedes</th><th></th></tr></thead><tbody>' +
        list.map((t) => '<tr><td class="pname"><b>' + esc(t.email || '(usuario borrado)') + '</b>' + (t.me ? '<small>Tú</small>' : '') + '</td>' +
          '<td><span class="pill ' + (t.role === 'dueno' ? 'pill--warn' : 'pill--blue') + '">' + (t.role === 'dueno' ? 'Dueño' : 'Vendedor') + '</span></td>' +
          '<td>' + (t.role === 'dueno' || !t.sedes.length ? 'Todas' : t.sedes.map(sedeName).join(', ')) + '</td>' +
          '<td>' + (t.me ? '' : '<button class="tbtn tbtn--danger" data-tmrm="' + esc(t.user_id) + '" data-email="' + esc(t.email || '') + '">Quitar</button>') + '</td></tr>').join('') +
        '</tbody></table></div>';
    };
    M.teamList().then(paint).catch((er) => { $('#tml').innerHTML = '<p class="form__msg err">' + esc(er.message) + '</p>'; });
    $('#tmf').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target;
      const sedes = $$('input[name=sede]:checked', f).map((i) => i.value);
      if (f.role.value === 'vendedor' && !sedes.length) { toast('Elige al menos una sede'); return; }
      try { paint(await M.teamSet(f.email.value.trim(), f.role.value, f.role.value === 'dueno' || sedes.length === SEDES.length ? [] : sedes)); f.reset(); toast('Equipo actualizado ✓'); }
      catch (er) { toast(er.message); }
    });
    $('#tml').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-tmrm]'); if (!b) return;
      if (!confirm('¿Quitarle el acceso al panel a ' + b.dataset.email + '?')) return;
      try { paint(await M.teamRemove(b.dataset.tmrm)); toast('Acceso quitado'); } catch (er) { toast(er.message); }
    });
  };

  // ================= SORTEOS =================
  let rmonth = null, lastWinner = null;
  views.sorteos = function () {
    const st = db().settings;
    rmonth = rmonth || st.raffleMonth;
    const months = Array.from(new Set([st.raffleMonth].concat(db().raffle.map((r) => r.month)))).sort().reverse();
    const list = db().raffle.filter((r) => r.month === rmonth);
    const wins = db().winners.filter((w) => w.month === rmonth);
    main().innerHTML = '<div class="ph"><div><h2>Sorteos</h2><p>Participantes registrados desde la web.</p></div>' +
      '<div class="bar"><select id="rm">' + months.map((m) => '<option' + (m === rmonth ? ' selected' : '') + '>' + m + '</option>').join('') + '</select>' +
      '<select id="rsede"><option value="">Ambas sedes</option>' + SEDES.map((k) => '<option value="' + k + '">' + esc(sedeName(k)) + '</option>').join('') + '</select>' +
      '<button class="tbtn tbtn--gold" data-draw>🎲 Sortear ganador</button><button class="tbtn" data-xls="raffle">Descargar Excel</button></div></div>' +
      (lastWinner ? '<div class="winner"><span class="kicker">Ganador ' + esc(lastWinner.month) + '</span><b>' + esc(lastWinner.nombre + ' ' + lastWinner.apellido) + '</b><span>' + esc(lastWinner.phone) + ' · ' + esc(sedeName(lastWinner.sede)) + '</span></div>' : '') +
      '<div class="panel"><h3>Sorteo activo</h3><form class="form" id="rcfg"><div class="grid3">' +
      '<label>Mes activo<input name="month" type="month" value="' + esc(st.raffleMonth) + '"></label>' +
      '<label style="grid-column:span 2">Premio del mes<input name="prize" value="' + esc(st.rafflePrize) + '"></label></div><div><button class="btn btn--gold btn--sm">Guardar</button></div></form></div>' +
      (wins.length ? '<div class="panel"><h3>Ganadores de ' + esc(rmonth) + '</h3>' + wins.map((w) => '<div class="reward" style="margin-bottom:6px"><span>🏆 ' + esc(w.nombre + ' ' + w.apellido) + ' · ' + esc(w.phone) + ' · ' + esc(sedeName(w.sede)) + '</span><small class="muted">' + fmtDate(w.date) + '</small></div>').join('') + '</div>' : '') +
      '<div class="tbl-wrap"><table><thead><tr><th>#</th><th>Nombre</th><th>Apellido</th><th>Celular</th><th>Sede</th><th>Registro</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map((r, i) => '<tr><td>' + (list.length - i) + '</td><td>' + esc(r.nombre) + '</td><td>' + esc(r.apellido) + '</td><td>' + esc(r.phone) + '</td><td>' + esc(sedeName(r.sede)) + '</td><td>' + fmtDate(r.date) + '</td><td><button class="tbtn tbtn--danger" data-rmr="' + esc(r.id) + '">Quitar</button></td></tr>').join('') : '<tr><td colspan="7" class="empty-row">Sin participantes este mes.</td></tr>') +
      '</tbody></table></div><p class="fine">' + list.length + ' participantes en ' + esc(rmonth) + '.</p>';
    $('#rm').addEventListener('change', (e) => { rmonth = e.target.value; lastWinner = null; views.sorteos(); });
    $('#rcfg').addEventListener('submit', (e) => { e.preventDefault(); st.raffleMonth = e.target.month.value || st.raffleMonth; st.rafflePrize = e.target.prize.value.trim(); rmonth = st.raffleMonth; M.save(); views.sorteos(); toast('Sorteo actualizado ✓'); });
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || tab !== 'sorteos') return;
    if (t.matches('[data-draw]')) {
      const sede = $('#rsede').value;
      const pool = db().raffle.filter((r) => r.month === rmonth && (!sede || r.sede === sede) && !db().winners.some((w) => w.month === rmonth && w.phone === r.phone));
      if (!pool.length) { toast('No hay participantes disponibles para sortear'); return; }
      const arr = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(arr);
      const w = pool[arr[0] % pool.length];
      lastWinner = Object.assign({}, w, { date: new Date().toISOString() });
      db().winners.unshift(lastWinner); M.save(); views.sorteos();
    } else if (t.matches('[data-rmr]')) {
      if (!confirm('¿Quitar a este participante?')) return;
      db().raffle = db().raffle.filter((r) => r.id !== t.dataset.rmr); M.save(); views.sorteos();
    }
  });

  // ================= SEDES =================
  views.sedes = function () {
    main().innerHTML = '<div class="ph"><div><h2>Sedes</h2><p>Datos que se muestran en la web y a dónde llegan los pedidos por WhatsApp.</p></div></div>' +
      '<div class="grid2">' + SEDES.map((k) => { const s = db().sedes[k]; return '<div class="panel"><h3>' + esc(s.name) + '</h3><form class="form" data-sedef="' + k + '">' +
        '<img src="' + esc(s.cover) + '" alt="" style="width:100%;height:140px;object-fit:cover;border-radius:12px" data-cov>' +
        '<div class="row2"><label>Subir portada<input type="file" accept="image/*" data-covfile></label><label>o enlace de portada<input name="cover" value="' + esc(s.cover.startsWith('data:') ? '' : s.cover) + '"></label></div>' +
        '<label>Nombre<input name="name" value="' + esc(s.name) + '" required></label>' +
        '<label>Dirección<input name="address" value="' + esc(s.address) + '"></label>' +
        '<label>Horario<input name="hours" value="' + esc(s.hours) + '"></label>' +
        '<div class="row2"><label>WhatsApp (con 51)<input name="whatsapp" inputmode="numeric" value="' + esc(s.whatsapp) + '"></label>' +
        '<label>Costo de delivery (S/)<input name="deliveryFee" type="number" min="0" step="0.5" value="' + esc(s.deliveryFee) + '"></label></div>' +
        '<label>Enlace de Google Maps<input name="maps" value="' + esc(s.maps) + '"></label>' +
        '<label>Instagram de esta sede<input name="instagram" placeholder="https://www.instagram.com/…" value="' + esc(M.igOf(k)) + '"></label>' +
        '<div><button class="btn btn--gold btn--sm">Guardar ' + esc(s.name) + '</button></div></form></div>'; }).join('') + '</div>';
    $$('[data-sedef]').forEach((form) => {
      let cover = null;
      form.querySelector('[data-covfile]').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; cover = await fileToDataURL(f, 1200); form.querySelector('[data-cov]').src = cover; });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); const s = db().sedes[form.dataset.sedef]; const f = e.target;
        if (cover && cover.startsWith('data:')) { try { cover = await M.uploadImage(cover, 'portada'); } catch (er) { toast(er.message); return; } }
        const wa = f.whatsapp.value.replace(/\D/g, '');
        if (wa.length < 9) { toast('Revisa el número de WhatsApp'); return; }
        Object.assign(s, { name: f.name.value.trim(), address: f.address.value.trim(), hours: f.hours.value.trim(), whatsapp: wa.length === 9 ? '51' + wa : wa, deliveryFee: Math.max(0, Number(f.deliveryFee.value) || 0), maps: f.maps.value.trim(), instagram: f.instagram.value.trim() });
        if (cover) s.cover = cover; else if (f.cover.value.trim()) s.cover = f.cover.value.trim();
        M.save(); toast('Sede guardada ✓'); views.sedes();
      });
    });
  };

  // ================= CONFIGURACIÓN =================
  views.config = function () {
    const st = db().settings;
    main().innerHTML = '<div class="ph"><div><h2>Configuración</h2><p>Descuentos, Instagram, acceso y respaldo.</p></div></div>' +
      '<div class="panel"><h3>Beneficios</h3><form class="form" id="cfg"><div class="grid3">' +
      '<label>1ra compra web (%)<input name="firstPct" type="number" min="0" max="50" value="' + st.firstPct + '"></label>' +
      '<label>Tarjeta: 5ta compra (%)<input name="loyalty5" type="number" min="0" max="50" value="' + st.loyalty5 + '"></label>' +
      '<label>Tarjeta: 10ma compra (%)<input name="loyalty10" type="number" min="0" max="50" value="' + st.loyalty10 + '"></label>' +
      '<label>Compra mínima para ganar sello (S/)<input name="stampMin" type="number" min="0" step="1" value="' + st.stampMin + '"></label>' +
      '<label style="grid-column:span 2">Decoración de temporada<select name="theme">' + [['auto', 'Automática: Verano del 1 dic al 31 mar'], ['verano', 'Verano siempre'], ['navidad', 'Navidad siempre'], ['normal', 'Apagada']].map((o) => '<option value="' + o[0] + '"' + ((st.theme || 'auto') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
      '<p class="fine">La compra mínima también vale para usar el descuento de la tarjeta. Con 0, toda compra suma. El cambio vale para las compras nuevas.</p>' +
      '<label>Instagram general (si una sede no tiene el suyo)<input name="instagram" value="' + esc(st.instagram) + '"></label>' +
      (M.online ? '' : '<label>PIN del panel<input name="adminPin" value="' + esc(st.adminPin) + '" minlength="4" required></label>') +
      '<div><button class="btn btn--gold btn--sm">Guardar</button></div></form></div>' +
      '<div class="panel"><h3>Control de stock</h3>' + (M.has11()
        ? '<form class="form" id="stk"><label>¿La tienda mira el stock?<select name="mode">' +
          '<option value="free"' + (st.noStock ? ' selected' : '') + '>Sin control: todo sale disponible y los pedidos no descuentan (stock libre)</option>' +
          '<option value="on"' + (st.noStock ? '' : ' selected') + '>Con control: descuenta en cada pedido y marca “Agotado” lo que llegue a 0</option></select></label>' +
          '<p class="fine">Antes de activar el control, carga el stock real de cada sede en <b>Productos y stock</b>: lo que esté en 0 saldrá agotado. Los pedidos hechos con stock libre no descuentan ni devuelven stock al cancelarlos.</p>' +
          '<div><button class="btn btn--gold btn--sm">Guardar</button></div></form>'
        : '<p class="fine">Para vender sin control de stock, ejecuta el archivo <b>11_stock_libre.sql</b> en Supabase (SQL Editor → Run) y recarga esta página.</p>') + '</div>' +
      (M.online
        ? '<div class="panel"><h3>Respaldo</h3><p class="fine">Los datos están en línea (Supabase) y se comparten entre ambas sedes. Igual puedes descargar una copia cuando quieras.</p>' +
          '<div class="bar"><button class="tbtn tbtn--gold" data-backup>Descargar respaldo (.json)</button></div></div>'
        : '<div class="panel"><h3>Respaldo</h3><p class="fine">Hoy los datos viven en este navegador. Descarga un respaldo con frecuencia y súbelo en otro equipo si cambias de computadora.</p>' +
          '<div class="bar"><button class="tbtn tbtn--gold" data-backup>Descargar respaldo (.json)</button><label class="tbtn" style="display:inline-flex;align-items:center;cursor:pointer">Restaurar respaldo<input type="file" accept="application/json" id="restore" hidden></label>' +
          '<button class="tbtn tbtn--danger" data-reset>Restablecer datos iniciales</button></div></div>');
    $('#cfg').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      ['firstPct', 'loyalty5', 'loyalty10', 'stampMin'].forEach((k) => { st[k] = Math.max(0, Number(f[k].value) || 0); });
      st.theme = f.theme.value;
      st.instagram = f.instagram.value.trim(); if (f.adminPin) st.adminPin = f.adminPin.value.trim() || st.adminPin;
      M.save(); toast('Configuración guardada ✓');
    });
    if ($('#stk')) $('#stk').addEventListener('submit', (e) => {
      e.preventDefault(); const free = e.target.mode.value === 'free';
      if (!free && st.noStock && !confirm('Desde ahora la tienda descontará stock y marcará “Agotado” lo que esté en 0. ¿Ya cargaste el stock real de las dos sedes?')) return;
      st.noStock = free; M.save(); toast(free ? 'Stock libre activado ✓' : 'Control de stock activado ✓');
    });
    if ($('#restore')) $('#restore').addEventListener('change', (e) => {
      const file = e.target.files[0]; if (!file) return;
      const fr = new FileReader();
      fr.onload = () => { try { const data = JSON.parse(fr.result); if (!data.products) throw 0; if (!confirm('Esto reemplaza todos los datos actuales por el respaldo. ¿Continuar?')) return; M.replace(data); toast('Respaldo restaurado ✓'); show('dash'); } catch (er) { toast('Archivo de respaldo inválido'); } };
      fr.readAsText(file);
    });
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-backup]')) download('mqg-respaldo-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db(), null, 1), 'application/json');
    else if (t.matches('[data-reset]')) {
      if (!confirm('Se borrarán pedidos, clientes, premios y participantes, y los productos volverán a sus precios iniciales. No se puede deshacer. ¿Continuar?')) return;
      M.reset(); toast('Datos restablecidos'); show('dash');
    } else if (t.matches('[data-xls]')) exportXLS(t.dataset.xls);
  });

  // ---------- descargas ----------
  function download(name, data, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  const C = (v, s) => ({ v, s });
  const telC = (p) => (/^9\d{8}$/.test(p || '') ? C(Number(p), 'tel') : C(p || '', 't')), dniC = (d) => (/^\d{8}$/.test(d || '') ? C(Number(d), 'dni') : C(d || '', 't')), dateC = (d, s) => (d ? C(new Date(d), s || 'd') : C('', 't'));
  const XL = () => window.MQGExcel;
  // hoja con una tabla: título, encabezado fijo, filtros y (si se pide) una fila de total
  function tableSheet(name, title, sub, cols, rows, sumCol) {
    const L = XL().col, out = [{ h: 30, c: [C(title, 'title')] }, { h: 20, c: [C(sub, 'sub')] }, { h: 8, c: [] }, { h: 24, c: cols.map((k) => C(k[0], k[2] || 'h')) }];
    rows.forEach((r) => out.push({ h: Math.min(400, Math.max(20, 4 + 15 * Math.max.apply(null, r.map((x, k) => (x && typeof x.v === 'string' ? x.v.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / (cols[k][1] - 1))), 0) : 1))))), c: r }));
    const end = 4 + rows.length;
    if (sumCol != null && rows.length) out.push({ h: 24, c: cols.map((k, n) => (n === sumCol ? { v: rows.reduce((s, r) => s + r[n].v, 0), f: 'SUBTOTAL(109,' + L(n) + '5:' + L(n) + end + ')', s: 'tm' } : C(n === 0 ? 'Total' : '', 'tt'))) });
    return { name, cols: cols.map((k) => k[1]), rows: out, freeze: 4, filter: rows.length ? 'A4:' + L(cols.length - 1) + end : '' };
  }
  // hoja de resumen: cifras arriba y, por cada bloque, su tabla a la izquierda y su gráfico a la derecha
  function sumSheet(title, sub, kpis, blocks) {
    const rows = [{ h: 30, c: [C(title, 'title')] }, { h: 20, c: [C(sub, 'sub')] }, { h: 8, c: [] }], merges = [], charts = [];
    kpis.forEach(([l, v, s]) => { rows.push({ h: 26, c: [C(l, 'kl'), C(v, s || 'kv'), C('', 'kv')] }); merges.push('B' + rows.length + ':C' + rows.length); });
    rows.push({ c: [] });
    blocks.filter((b) => b.rows.length).forEach((b) => {
      const start = rows.length, two = b.heads.length === 2, by = b.by || (two ? 'n' : 'total');
      rows.push({ h: 24, c: [C(b.title, 'sec'), C('', 'sec'), C('', 'sec')] }, { h: 20, c: b.heads.map((h, k) => C(h, k ? 'hr' : 'h')) });
      const a = rows.length + 1; b.rows.forEach((g) => rows.push({ h: 20, c: [C(g.k, 't'), C(g.n, 'n')].concat(two ? [] : [C(g.total, 'm')]) }));
      const z = rows.length, L = by === 'n' ? 'B' : 'C';
      if (!b.top) rows.push({ h: 22, c: [C('Total', 'tt'), { v: b.rows.reduce((s, g) => s + g.n, 0), f: 'SUM(B' + a + ':B' + z + ')', s: 'tn' }].concat(two ? [] : [{ v: b.rows.reduce((s, g) => s + g.total, 0), f: 'SUM(C' + a + ':C' + z + ')', s: 'tm' }]) });
      const n = b.type === 'col' ? b.rows.length : Math.min(12, b.rows.length), h = Math.max(10, Math.min(18, n + 4));
      charts.push({ title: b.chart, type: b.type || 'bar', cat: "'Resumen'!$A$" + a + ':$A$' + (a + n - 1), val: "'Resumen'!$" + L + '$' + a + ':$' + L + '$' + (a + n - 1), cats: b.rows.slice(0, n).map((g) => g.k), vals: b.rows.slice(0, n).map((g) => g[by]), fmt: by === 'n' ? 'int' : 'money', at: [4, start, 11, start + h] });
      do rows.push({ h: 20, c: [] }); while (rows.length < start + h + 1);
    });
    return { name: 'Resumen', cols: [44, 13, 17, 3, 13, 13, 13, 13, 13, 13, 13], rows, merges, charts };
  }
  const MODO = { recojo: 'Recojo en tienda', delivery: 'Delivery', tienda: 'Compra en tienda' };
  // lista de ventas: la caja usa la fecha de pago; pedidos, la fecha en que se hizo
  function ordersSheet(name, title, sub, list, paid) {
    const cols = [['Fecha y hora', 21], ['Cliente', 24], ['Celular', 14], ['DNI', 11], ['Sede', 12], ['Entrega', 18], ['Productos', 42], ['Regalos', 24], ['Descuentos', 34], ['Forma de pago', 15]].concat(paid ? [] : [['Estado', 13]], [['Total', 14, 'hr'], ['Atendió', 28], ['Nota', 22], ['N° de pedido', 14]]);
    const rows = list.map((o) => [dateC(paid ? M.paidAt(o) : o.date), C(o.customer.name, 'b'), telC(o.customer.phone), dniC(o.customer.dni), C(sedeName(o.sede), 't'), C((MODO[o.mode] || cap(o.mode)) + (o.address ? '\n' + o.address : ''), 't'),
      C(o.items.map((i) => i.qty + ' × ' + i.name + (i.detail && i.kind !== 'pack' ? ' (' + i.detail + ')' : '')).join('\n'), 't'), C((o.gifts || []).join('\n'), 't'), C((o.discounts || []).map((d) => d.label + (d.amount > 0 && !/S\/ ?[\d.,]+$/.test(d.label) ? ' (' + money(d.amount) + ')' : '')).join('\n'), 't'), C(o.payment || 'Sin anotar', 't')]
      .concat(paid ? [] : [C(cap(stl(o.status)), o.status === 'entregado' ? 'ok' : o.status === 'cancelado' ? 'bad' : 'warn')], [C(o.total, 'mb'), C(M.paidBy(o), 't'), C(o.notes || '', 't'), C(o.id, 't')]));
    return tableSheet(name, title, sub, cols, rows, paid ? 10 : null);
  }
  // por día; si son muchos días, por mes
  function byTime(list, at) {
    const days = M.sumBy(list, (o) => M.dayPE(at(o))).sort((a, b) => a.k.localeCompare(b.k)); if (!days.length) return { rows: [], word: 'día' };
    if (Date.parse(days[days.length - 1].k) - Date.parse(days[0].k) <= 31 * 864e5) {
      const all = []; for (let d = days[0].k; d <= days[days.length - 1].k; d = addDays(d, 1)) all.push(days.find((g) => g.k === d) || { k: d, n: 0, total: 0 });   // los días sin ventas también se ven
      return { word: 'día', rows: all.map((g) => Object.assign({}, g, { k: shortDay(g.k) + '/' + g.k.slice(0, 4) })) };
    }
    return { word: 'mes', rows: M.sumBy(list, (o) => M.dayPE(at(o)).slice(0, 7)).sort((a, b) => a.k.localeCompare(b.k)).map((g) => Object.assign({}, g, { k: cap(MESES[Number(g.k.slice(5)) - 1]) + ' ' + g.k.slice(0, 4) })) };
  }
  function salesBlocks(list, at, many) {
    const H = ['Ventas', 'Total'], tm = byTime(list, at), name = (rows, fn) => rows.map((g) => Object.assign({}, g, { k: fn(g.k) }));
    return [{ title: 'Por forma de pago', heads: ['Forma de pago'].concat(H), rows: M.sumBy(list, (o) => o.payment || 'Sin anotar'), chart: 'Cobrado por forma de pago' }]
      .concat(many ? [{ title: 'Por sede', heads: ['Sede'].concat(H), rows: name(M.sumBy(list, (o) => o.sede), sedeName), chart: 'Cobrado por sede' }] : [])
      .concat([{ title: 'Por vendedor', heads: ['Vendedor'].concat(H), rows: M.sumBy(list, (o) => M.paidBy(o) || 'Sin registrar'), chart: 'Cobrado por vendedor' }])
      .concat(tm.rows.length > 1 ? [{ title: 'Por ' + tm.word, heads: [cap(tm.word)].concat(H), rows: tm.rows, type: 'col', chart: 'Cobrado por ' + tm.word }] : [])
      .concat([{ title: 'Productos más vendidos (precio sin descuentos)', heads: ['Producto', 'Unidades', 'Importe'], rows: M.soldItems(list).slice(0, 20), by: 'n', top: true, chart: 'Unidades vendidas' }]);
  }
  const countBy = (list, key) => { const m = {}; list.forEach((r) => { const k = key(r); m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map((k) => ({ k, n: m[k] })).sort((a, b) => b.n - a.n); };
  function exportXLS(kind) {
    const today = M.todayPE(), made = 'Descargado el ' + longDay(today); let sheets, file = kind;
    if (kind === 'caja') {
      const r = cjRange(), c = M.cash({ from: r.from, to: r.to, sede: cj.sede }), where = cj.sede ? sedeName(cj.sede) : 'Moquegua e Ilo', sub = cap(r.text) + ' · ' + where;
      sheets = [sumSheet('Suplementos MQG · Caja', sub, [['Total cobrado', c.total, 'kvm'], ['Ventas', c.n], ['En efectivo', c.efectivo, 'kvm'], ['Pedidos por cobrar (de cualquier día)', c.dueTotal, 'kvm']], salesBlocks(c.list, M.paidAt, !cj.sede)), ordersSheet('Ventas', 'Ventas cobradas', sub, c.list, true)];
      file = 'Caja-' + r.from + (r.one ? '' : '-al-' + r.to) + (cj.sede ? '-' + sedeName(cj.sede) : '');
    } else if (kind === 'orders') {
      const list = db().orders.filter((o) => M.canSede(o.sede) && (!of.status || o.status === of.status) && (!of.sede || o.sede === of.sede)), paid = list.filter((o) => o.status === 'entregado'), due = list.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado'), sum = (l) => l.reduce((s, o) => s + o.total, 0);
      const sub = (of.sede ? sedeName(of.sede) : 'Moquegua e Ilo') + (of.status ? ' · solo pedidos en estado ' + stl(of.status) : '') + ' · ' + made;
      sheets = [sumSheet('Suplementos MQG · Pedidos', sub, [['Total cobrado', sum(paid), 'kvm'], ['Pedidos pagados', paid.length], ['Por cobrar', sum(due), 'kvm'], ['Pedidos por cobrar', due.length], ['Pedidos cancelados', list.length - paid.length - due.length]], salesBlocks(paid, M.paidAt, !of.sede)), ordersSheet('Pedidos', 'Todos los pedidos', sub, list, false)];
      file = 'Pedidos-' + today;
    } else if (kind === 'clients') {
      const list = M.customers(), top = list.slice().sort((a, b) => b.spent - a.spent).slice(0, 10);
      const cols = [['Nombre', 26], ['Celular', 14], ['DNI', 11], ['Sede', 13], ['Compras', 10, 'hr'], ['Sellos', 9, 'hr'], ['Total gastado', 15, 'hr'], ['Última compra', 21], ['Cumpleaños', 17], ['Objetivo', 16], ['Se le puede escribir', 18], ['Notas', 34]];
      sheets = [sumSheet('Suplementos MQG · Clientes', made, [['Clientes', list.length], ['Total gastado', list.reduce((s, c) => s + c.spent, 0), 'kvm']], [{ title: 'Los 10 que más compran', heads: ['Cliente', 'Compras', 'Total'], rows: top.map((c) => ({ k: c.name, n: c.orders, total: c.spent })), top: true, chart: 'Total gastado por cliente' }, { title: 'Clientes por sede', heads: ['Sede', 'Clientes'], rows: countBy(list, (c) => sedeName(c.sede)), chart: 'Clientes por sede' }]),
        tableSheet('Clientes', 'Todos los clientes', made + ' · datos personales: no compartir', cols, list.map((c) => [C(c.name, 'b'), telC(c.phone), dniC(c.dni), C(sedeName(c.sede), 't'), C(c.orders, 'n'), C(c.stamps, 'n'), C(c.spent, 'mb'), dateC(c.last), C(bdayText(c.profile.birthday), 't'), C(GOALS[c.profile.goal] || '', 't'), C(c.profile.consent ? 'Sí' : 'No', c.profile.consent ? 'ok' : 't'), C(c.profile.notes || '', 't')]))];
      file = 'Clientes-' + today;
    } else if (kind === 'premios') {
      const list = premList(), ST = { espera: ['En espera', 'warn'], pedido: ['En un pedido', 'warn'], entregado: ['Entregado', 'ok'], anulado: ['Anulado', 'bad'] }, st = (r) => M.rewardState(r), n = (k) => list.filter((r) => st(r) === k).length, live = list.filter((r) => st(r) !== 'anulado');
      const cols = [['Cliente', 26], ['Celular', 14], ['Premio', 26], ['Estado', 14], ['Ganó el', 21], ['Sede', 13], ['Entregado el', 21], ['Entregado en', 15], ['Entregado por', 30], ['Código del premio', 18], ['N° de pedido', 14]];
      sheets = [sumSheet('Suplementos MQG · Premios de la ruleta', made, [['En espera', n('espera') + n('pedido')], ['Entregados', n('entregado')]], [{ title: 'Por entregar', heads: ['Premio', 'Cantidad'], rows: countBy(list.filter((r) => ['espera', 'pedido'].includes(st(r))), (r) => M.prizeText(r.prize)), chart: 'Premios por entregar' }, { title: 'Todos los que salieron', heads: ['Premio', 'Cantidad'], rows: countBy(live, (r) => M.prizeText(r.prize)), chart: 'Premios que salieron en la ruleta' }]),
        tableSheet('Premios', 'Lista de premios', made, cols, list.map((r) => [C(r.name || 'Sin nombre', 'b'), telC(r.phone), C(M.prizeText(r.prize), 'b'), C(ST[st(r)][0], ST[st(r)][1]), dateC(r.createdAt), C(orderSede(r) ? sedeName(orderSede(r)) : '', 't'), dateC(st(r) === 'entregado' ? r.redeemedAt : ''), C(st(r) !== 'entregado' ? '' : r.redeemedSede ? sedeName(r.redeemedSede) : 'Con un pedido', 't'), C(st(r) === 'entregado' ? r.redeemedBy || '' : '', 't'), C(r.code, 't'), C(r.orderId || '', 't')]))];
      file = 'Premios-' + today;
    } else {
      const list = db().raffle.filter((r) => r.month === rmonth), mes = cap(MESES[Number(rmonth.slice(5)) - 1]) + ' ' + rmonth.slice(0, 4);
      sheets = [tableSheet('Participantes', 'Sorteo de ' + mes, plural(list.length, 'participante') + ' · ' + made, [['Nombre', 22], ['Apellido', 22], ['Celular', 14], ['Sede', 14], ['Se inscribió el', 21]], list.map((r) => [C(r.nombre, 'b'), C(r.apellido, 'b'), telC(r.phone), C(sedeName(r.sede), 't'), dateC(r.date)]))];
      file = 'Sorteo-' + rmonth;
    }
    download('MQG-' + file + '.xlsx', XL().build(sheets)); toast('Excel descargado ✓');
  }

  // otra persona guardó mientras tenías el panel abierto: se juntaron los dos cambios
  M.onMerge((names) => { const t = $('#toast'); t.textContent = names.length ? 'Otra persona también cambió ' + names.slice(0, 2).join(' y ') + '. Quedó lo tuyo: revísalo.' : 'Otra persona también guardó cambios. Se juntaron con los tuyos ✓'; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 7000); });
  M.onChange(() => { if (!$('#app').hidden) badge(); if (!$('#app').hidden && $('#modal').hidden && !document.activeElement.closest('.cell-in, form')) rerender(); });
  if (!M.online && sessionStorage.getItem('mqg_admin') === '1') enter();
  if (M.online) {
    if (M.recoveryError) { $('#loginMsg').textContent = M.recoveryError; history.replaceState(null, '', location.pathname); }
    if (M.recovery) showPw(); else M.adminResume().then((ok) => { if (ok && !M.recovery) enter(); });
    M.onRecovery(showPw);
    // traer pedidos nuevos cada minuto y al volver a la pestaña (si no estás editando)
    const idle = () => ['dash', 'pedidos', 'caja', 'premios', 'productos', 'clientes'].includes(tab) && !$('#app').hidden && $('#modal').hidden && !(document.activeElement && document.activeElement.closest('.cell-in, form'));
    const refresh = () => { if (M.isAdmin && idle() && document.visibilityState === 'visible') M.adminLoad(true).catch(() => {}); };
    setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
  }
})();
