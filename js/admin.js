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

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200); }
  function openModal(html) { $('#modalBox').innerHTML = '<button class="x" data-close aria-label="Cerrar">✕</button>' + html; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; }
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- acceso ----------
  // en línea: correo y contraseña de Supabase · demo: PIN
  $$(M.online ? '[data-local]' : '[data-online]').forEach((el) => { el.hidden = true; });
  $$(M.online ? '[data-online] input' : '[data-local] input').forEach((el) => { el.required = true; });
  // pestañas según el nivel: el vendedor solo ve Pedidos, Stock y Clientes
  const STAFF_TABS = ['pedidos', 'productos', 'clientes'];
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
    views[tab]();
  }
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
    const low = d.products.filter((p) => p.active && SEDES.some((k) => M.stockOf(p, k) <= 2));
    const raffleN = d.raffle.filter((r) => r.month === d.settings.raffleMonth).length;
    const pend = d.rewards.filter((r) => r.status === 'pendiente').length;
    const bySede = SEDES.map((k) => ({ k, n: valid.filter((o) => o.sede === k).length, s: valid.filter((o) => o.sede === k).reduce((a, o) => a + o.total, 0) }));
    main().innerHTML = '<div class="ph"><div><h2>Resumen</h2><p>Así va Suplementos MQG.</p></div></div>' +
      '<div class="kpis">' +
      kpi('Ventas totales', money(sales), valid.length + ' pedidos') +
      kpi('Pedidos de hoy', todayOrders.length, money(todayOrders.reduce((s, o) => s + o.total, 0))) +
      bySede.map((b) => kpi(sedeName(b.k), money(b.s), b.n + ' pedidos')).join('') +
      kpi('Clientes', M.customers().length, 'con al menos 1 pedido') +
      kpi('Sorteo del mes', raffleN, 'participantes') +
      kpi('Premios ruleta', pend, 'pendientes de canje') +
      kpi('Productos activos', d.products.filter((p) => p.active).length, low.length + ' con stock bajo') +
      '</div>' +
      '<div class="grid2"><div class="panel"><h3>Stock bajo (≤ 2)</h3>' +
      (low.length ? '<div class="tbl-wrap"><table><thead><tr><th>Producto</th>' + SEDES.map((k) => '<th>' + esc(sedeName(k)) + '</th>').join('') + '</tr></thead><tbody>' +
        low.slice(0, 12).map((p) => '<tr><td class="pname"><b>' + esc(p.name) + '</b><small>' + esc(p.detail) + '</small></td>' + SEDES.map((k) => { const n = M.stockOf(p, k); return '<td class="n"><span class="pill ' + (n === 0 ? 'pill--bad' : n <= 2 ? 'pill--warn' : 'pill--ok') + '">' + n + '</span></td>'; }).join('') + '</tr>').join('') +
        '</tbody></table></div>' + (low.length > 12 ? '<p class="fine">y ' + (low.length - 12) + ' más en Productos y stock.</p>' : '') : '<p class="fine">Todo con stock.</p>') +
      '</div><div class="panel"><h3>Últimos pedidos</h3>' + ordersTable(d.orders.slice(0, 6), true) + '</div></div>';
  };
  // descuento de tarjeta que le toca a quien ya tiene n compras
  const loyaltyAt = (n) => { const pos = (n % 10) + 1; const st = db().settings; return pos === 5 && st.loyalty5 ? { pct: st.loyalty5, label: '5ª compra' } : pos === 10 && st.loyalty10 ? { pct: st.loyalty10, label: '10ª compra' } : null; };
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
    main().innerHTML = '<div class="ph"><div><h2>' + (own ? 'Productos y stock' : 'Stock') + '</h2><p>' + (own ? db().products.length + ' productos. Los cambios se guardan al salir de cada casilla.' : 'Actualiza el stock de tu sede: el cambio se guarda al salir de la casilla. Los precios solo los cambia el dueño.') + '</p></div>' +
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

  // ================= PACKS Y REGALOS =================
  views.packs = function () {
    const st = db().settings;
    main().innerHTML = '<div class="ph"><div><h2>Packs y regalos</h2><p>Promociones en combo y reglas de regalos.</p></div><div class="bar"><button class="tbtn tbtn--gold" data-newpack>+ Nuevo pack</button></div></div>' +
      '<div class="panel"><h3>Reglas de precio y regalo</h3><form class="form" id="giftForm"><div class="grid3">' +
      '<label>Descuento 1ra compra web (%)<input name="firstPct" type="number" min="0" max="50" value="' + st.firstPct + '"></label>' +
      '<label>Regalo por compras desde (S/)<input name="giftThreshold" type="number" min="0" value="' + st.giftThreshold + '"></label>' +
      '<label>Regalo por monto<input name="thresholdGift" value="' + esc(st.thresholdGift) + '"></label></div>' +
      '<div><button class="btn btn--gold btn--sm">Guardar reglas</button></div></form></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Pack</th><th>Productos</th><th class="n">Precio normal</th><th class="n">Precio pack</th><th>Regalo</th><th>Visible</th><th></th></tr></thead><tbody>' +
      (db().packs.length ? db().packs.map((pk) => '<tr data-pack="' + esc(pk.id) + '"><td class="pname"><b>' + esc(pk.name) + (pk.featured ? ' <span class="pill pill--warn">Destacada</span>' : '') + '</b><small>' + esc(pk.tagline || '') + '</small></td>' +
        '<td><ul class="items-list">' + pk.items.map((id) => { const p = M.product(id); return '<li>' + (p ? esc(p.name + ' · ' + p.detail) : '<span style="color:var(--hot)">' + esc(id) + ' (no existe)</span>') + '</li>'; }).join('') + '</ul></td>' +
        '<td class="n">' + money(M.packRegular(pk)) + '</td><td class="n"><b style="color:var(--gold)">' + money(pk.price) + '</b></td><td>' + esc(pk.gift || '—') + '</td>' +
        '<td><button class="toggle" data-packtg aria-pressed="' + !!pk.active + '" aria-label="Visible"></button></td>' +
        '<td><button class="tbtn" data-editpack>Editar</button></td></tr>').join('') : '<tr><td colspan="7" class="empty-row">Aún no hay packs.</td></tr>') +
      '</tbody></table></div>';
    $('#giftForm').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      st.firstPct = Math.max(0, Number(f.firstPct.value) || 0); st.giftThreshold = Math.max(0, Number(f.giftThreshold.value) || 0); st.thresholdGift = f.thresholdGift.value.trim();
      M.save(); toast('Reglas guardadas ✓');
    });
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-packtg]')) { const pk = M.pack(t.closest('tr').dataset.pack); pk.active = !pk.active; t.setAttribute('aria-pressed', String(pk.active)); M.save(); }
    else if (t.matches('[data-editpack]')) editPack(t.closest('tr').dataset.pack);
    else if (t.matches('[data-newpack]')) editPack(null);
  });
  function editPack(id) {
    const pk = id ? M.pack(id) : { id: '', name: '', tagline: '', items: [], price: 0, gift: '', active: true };
    const opts = db().products.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name + ' · ' + p.detail + ' — ' + money(p.price)) + '</option>').join('');
    openModal('<h3>' + (id ? 'Editar pack' : 'Nuevo pack') + '</h3><p>Elige los productos y el precio del combo.</p><form class="form" id="pkform">' +
      '<label>Nombre<input name="name" required value="' + esc(pk.name) + '"></label>' +
      '<label>Frase corta<input name="tagline" value="' + esc(pk.tagline || '') + '"></label>' +
      '<div class="row2"><label>Etiqueta (ej. La más pedida)<input name="badge" maxlength="20" value="' + esc(pk.badge || '') + '"></label>' +
      '<label>Color de la promo<select name="theme">' + [['gold', 'Dorado'], ['hot', 'Rojo'], ['blue', 'Azul'], ['violet', 'Morado']].map((o) => '<option value="' + o[0] + '"' + ((pk.theme || 'gold') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
      '<label class="check"><input type="checkbox" name="featured"' + (pk.featured ? ' checked' : '') + '> <span>Mostrar en grande en “Promos de la semana”</span></label>' +
      '<label>Agregar producto<select id="pkadd"><option value="">Elegir…</option>' + opts + '</select></label>' +
      '<div id="pkitems"></div>' +
      '<div class="row2"><label>Precio del pack (S/)<input name="price" type="number" min="0" step="0.5" required value="' + (pk.price || '') + '"></label>' +
      '<label>Regalo del pack<input name="gift" value="' + esc(pk.gift || '') + '"></label></div>' +
      '<div style="display:flex;justify-content:space-between;gap:10px">' + (id ? '<button type="button" class="tbtn tbtn--danger" id="pkdel">Eliminar</button>' : '<span></span>') + '<button class="btn btn--gold btn--sm">Guardar</button></div></form>');
    let items = pk.items.slice();
    const draw = () => {
      const reg = items.reduce((s, x) => s + (M.product(x) ? M.product(x).price : 0), 0);
      $('#pkitems').innerHTML = (items.length ? items.map((x, i) => { const p = M.product(x); return '<div class="reward" style="margin-bottom:6px"><span>' + esc(p ? p.name + ' · ' + p.detail : x) + '</span><button type="button" class="tbtn tbtn--danger" data-rmi="' + i + '">Quitar</button></div>'; }).join('') : '<p class="fine">Sin productos aún.</p>') +
        '<p class="fine">Precio normal sumado: <b>' + money(reg) + '</b></p>';
    };
    draw();
    $('#pkadd').addEventListener('change', (e) => { if (e.target.value) { items.push(e.target.value); e.target.value = ''; draw(); } });
    $('#pkitems').addEventListener('click', (e) => { const b = e.target.closest('[data-rmi]'); if (b) { items.splice(Number(b.dataset.rmi), 1); draw(); } });
    if (id) $('#pkdel').addEventListener('click', () => { if (!confirm('¿Eliminar el pack “' + pk.name + '”?')) return; db().packs = db().packs.filter((x) => x.id !== id); M.save(); closeModal(); rerender(); });
    $('#pkform').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      if (items.length < 2) { toast('Un pack necesita al menos 2 productos'); return; }
      pk.badge = f.badge.value.trim(); pk.theme = f.theme.value; pk.featured = f.featured.checked;
      pk.name = f.name.value.trim(); pk.tagline = f.tagline.value.trim(); pk.items = items; pk.price = Number(f.price.value) || 0; pk.gift = f.gift.value.trim();
      if (!id) { pk.id = M.uid('pk-').toLowerCase(); db().packs.push(pk); }
      M.save(); closeModal(); rerender(); toast('Pack guardado ✓');
    });
  }

  // ================= RULETA =================
  views.ruleta = function () {
    const prizes = db().prizes;
    const total = prizes.reduce((s, z) => s + (Number(z.weight) || 0), 0) || 1;
    main().innerHTML = '<div class="ph"><div><h2>Ruleta</h2><p>Configura premios y probabilidad. Cada pedido habilita un solo giro; cada premio se canjea una sola vez.</p></div></div>' +
      '<div class="panel"><h3>Premios</h3><div class="prz prz--head"><span>Color</span><span>Texto en la ruleta</span><span>Tipo</span><span>Valor</span><span>Peso</span><span></span></div>' +
      '<div id="przList">' + prizes.map((z, i) => '<div class="prz" data-i="' + i + '">' +
        '<input type="color" data-k="color" value="' + esc(z.color || '#1B1B1F') + '">' +
        '<input data-k="label" value="' + esc(z.label) + '" maxlength="18">' +
        '<select data-k="type">' + [['pct', '% de descuento'], ['amt', 'S/ de descuento'], ['gift', 'Regalo'], ['ship', 'Delivery gratis']].map((o) => '<option value="' + o[0] + '"' + (z.type === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
        '<input data-k="value" value="' + esc(z.value) + '"' + (z.type === 'ship' ? ' disabled' : '') + ' placeholder="' + (z.type === 'gift' ? 'Ej. Shaker MQG' : 'Número') + '">' +
        '<div><input data-k="weight" type="number" min="0" value="' + z.weight + '"><span class="chance">' + Math.round((Number(z.weight) || 0) / total * 1000) / 10 + '%</span></div>' +
        '<button class="tbtn tbtn--danger" data-rmz aria-label="Quitar">✕</button></div>').join('') + '</div>' +
      '<div class="bar" style="margin-top:14px"><button class="tbtn" data-addz>+ Agregar premio</button><button class="tbtn tbtn--gold" data-savez>Guardar ruleta</button></div>' +
      '<p class="fine">El “peso” define la probabilidad: a más peso, más sale. Todos los segmentos se ven del mismo tamaño en la ruleta.</p></div>' +
      '<div class="panel"><h3>Premios entregados</h3>' + rewardsTable(db().rewards) + '</div>';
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
    } else if (t.matches('[data-rwst]')) {
      const r = db().rewards.find((x) => x.id === t.dataset.rwst); if (!r) return;
      if (r.status === 'pendiente') { if (!confirm('¿Marcar el premio ' + r.code + ' como canjeado?')) return; r.status = 'canjeado'; r.redeemedAt = new Date().toISOString(); r.redeemedOrder = 'tienda'; }
      else { r.status = 'pendiente'; delete r.redeemedOrder; }
      M.save(); views.ruleta();
    }
  });
  document.addEventListener('change', (e) => {
    if (tab !== 'ruleta') return;
    const s = e.target.closest('.prz [data-k="type"]'); if (s) { const v = s.closest('.prz').querySelector('[data-k="value"]'); v.disabled = s.value === 'ship'; v.placeholder = s.value === 'gift' ? 'Ej. Shaker MQG' : 'Número'; }
  });
  function rewardsTable(list) {
    return '<div class="tbl-wrap"><table><thead><tr><th>Código</th><th>Cliente</th><th>Premio</th><th>Pedido</th><th>Fecha</th><th>Estado</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map((r) => '<tr><td><code>' + esc(r.code) + '</code></td><td class="pname"><b>' + esc(r.name || '') + '</b><small>' + esc(r.phone) + '</small></td><td>' + esc(r.prize.label) + '</td><td>' + esc(r.orderId) + '</td><td>' + fmtDate(r.createdAt) + '</td>' +
        '<td><span class="pill ' + (r.status === 'pendiente' ? 'pill--ok' : '') + '">' + (r.status === 'pendiente' ? 'Pendiente' : 'Canjeado' + (r.redeemedOrder ? ' · ' + esc(r.redeemedOrder) : '')) + '</span>' + (r.status !== 'pendiente' && r.redeemedBy ? '<br><small class="muted">por ' + esc(r.redeemedBy) + '</small>' : '') + '</td>' +
        '<td><button class="tbtn" data-rwst="' + esc(r.id) + '">' + (r.status === 'pendiente' ? 'Marcar canjeado' : 'Reactivar') + '</button></td></tr>').join('') : '<tr><td colspan="7" class="empty-row">Aún no se ha girado la ruleta.</td></tr>') +
      '</tbody></table></div>';
  }

  // ================= PEDIDOS =================
  let of = { status: '', sede: '' };
  views.pedidos = function () {
    const list = db().orders.filter((o) => M.canSede(o.sede) && (!of.status || o.status === of.status) && (!of.sede || o.sede === of.sede));
    main().innerHTML = '<div class="ph"><div><h2>Pedidos</h2><p>' + db().orders.filter((o) => M.canSede(o.sede)).length + ' pedidos registrados. Cancelar un pedido devuelve el stock y el premio usado.</p></div>' +
      '<div class="bar"><select id="ofs"><option value="">Todos los estados</option>' + Object.keys(STATUS).map((s) => '<option' + (of.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
      (SEDES.filter(M.canSede).length > 1 ? '<select id="ofd"><option value="">Ambas sedes</option>' + SEDES.map((k) => '<option value="' + k + '"' + (of.sede === k ? ' selected' : '') + '>' + esc(sedeName(k)) + '</option>').join('') + '</select>' : '') +
      '<button class="tbtn tbtn--gold" data-instore>+ Venta en tienda</button>' + (M.isOwner() ? '<button class="tbtn" data-csv="orders">Exportar CSV</button>' : '') + '</div></div>' +
      ordersTable(list, false);
    $('#ofs').addEventListener('change', (e) => { of.status = e.target.value; views.pedidos(); });
    if ($('#ofd')) $('#ofd').addEventListener('change', (e) => { of.sede = e.target.value; views.pedidos(); });
  };
  function ordersTable(list, compact) {
    return '<div class="tbl-wrap"><table><thead><tr><th>Código</th><th>Fecha</th><th>Cliente</th><th>Sede</th>' + (compact ? '' : '<th>Entrega</th><th>Pago</th><th>Detalle</th>') + '<th class="n">Total</th><th>Estado</th>' + (compact ? '' : '<th></th>') + '</tr></thead><tbody>' +
      (list.length ? list.map((o) => '<tr><td><b>' + esc(o.id) + '</b>' + (o.channel === 'tienda' ? '<br><span class="pill">Tienda</span>' : '') + '</td><td>' + fmtDate(o.date) + '</td>' +
        '<td class="pname"><b>' + esc(o.customer.name) + '</b><small>' + esc(o.customer.phone) + ' · compra N° ' + (o.purchaseNumber || '—') + '</small></td><td>' + esc(sedeName(o.sede)) + '</td>' +
        (compact ? '' : '<td>' + (o.mode === 'recojo' ? 'Recojo' : o.mode === 'tienda' ? 'En tienda' : 'Delivery<br><small class="muted">' + esc(o.address) + '</small>') + '</td><td>' + esc(o.payment) + '</td>' +
          '<td><ul class="items-list">' + o.items.map((it) => '<li>' + it.qty + '× ' + esc(it.name) + '</li>').join('') + (o.gifts.length ? '<li>🎁 ' + esc(o.gifts.join(', ')) + '</li>' : '') + o.discounts.map((d) => '<li style="color:var(--ok)">' + esc(d.label) + '</li>').join('') + '</ul></td>') +
        '<td class="n"><b>' + money(o.total) + '</b></td>' +
        '<td>' + (compact ? '<span class="pill ' + STATUS[o.status] + '">' + o.status + '</span>' : '<select class="cell-in w" style="width:130px;text-align:left" data-ost="' + esc(o.id) + '">' + Object.keys(STATUS).map((s) => '<option' + (o.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' + (M.isOwner() && (o.updatedBy || o.createdBy) ? '<br><small class="muted">por ' + esc(o.updatedBy || o.createdBy) + '</small>' : '')) + '</td>' +
        (compact ? '' : '<td><a class="tbtn" style="display:inline-flex;align-items:center" target="_blank" rel="noopener" href="https://wa.me/51' + esc(o.customer.phone) + '">WhatsApp</a></td>') + '</tr>').join('')
        : '<tr><td colspan="10" class="empty-row">Aún no hay pedidos.</td></tr>') +
      '</tbody></table></div>';
  }
  document.addEventListener('change', (e) => {
    const s = e.target.closest('[data-ost]'); if (!s) return;
    if (s.value === 'cancelado' && !confirm('¿Cancelar el pedido ' + s.dataset.ost + '? Se devolverá el stock a la sede.')) { rerender(); return; }
    s.disabled = true;
    Promise.resolve(M.setOrderStatus(s.dataset.ost, s.value)).then(() => { toast('Estado actualizado'); rerender(); }).catch((er) => { toast(er.message); rerender(); });
  });

  // venta presencial (suma a la tarjeta y habilita un giro)
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-instore]'); if (!t) return;
    openModal('<h3>Venta en tienda</h3><p>Registra una compra presencial: suma un sello a la Tarjeta MQG y habilita un giro de ruleta.</p><form class="form" id="isf">' +
      '<div class="row2"><label>Nombre<input name="name" required></label><label>Celular<input name="phone" required inputmode="numeric"></label></div>' +
      '<div class="row2"><label>Sede<select name="sede">' + SEDES.filter(M.canSede).map((k) => '<option value="' + k + '">' + esc(sedeName(k)) + '</option>').join('') + '</select></label>' +
      '<label>Monto total (S/)<input name="total" type="number" min="0" step="0.5" required></label></div>' +
      '<label>Pago<select name="payment">' + ['Efectivo', 'Yape', 'Plin', 'Tarjeta', 'Transferencia'].map((p) => '<option>' + p + '</option>').join('') + '</select></label>' +
      '<label>Detalle (opcional)<input name="detail" placeholder="Ej. Nitro Whey 1.1kg + creatina"></label>' +
      '<div id="isInfo" class="fine"></div><button class="btn btn--gold btn--sm">Registrar venta</button></form>');
    const f = $('#isf');
f.phone.addEventListener('input', async () => {
      const ph = f.phone.value;
      if (!M.validPhone(ph)) { $('#isInfo').textContent = ''; return; }
      try {
        const c = await M.staffCustomer(ph); if (M.normPhone(f.phone.value) !== c.phone) return;
        if (c.name && !f.name.value) f.name.value = c.name;
        const l = loyaltyAt(c.purchases);
        $('#isInfo').innerHTML = 'Esta será su compra N° ' + (c.purchases + 1) + '.' + (l ? ' <b style="color:var(--gold)">Aplica −' + l.pct + '% por tarjeta.</b>' : '') + (c.rewards.length ? ' Tiene premio pendiente: <b style="color:var(--ok)">' + esc(c.rewards[0].prize.label) + '</b> (canjéalo en ' + (M.isOwner() ? 'Clientes' : 'Consultar cliente') + ' si lo usa).' : '');
      } catch (er) { $('#isInfo').textContent = er.message; }
    });
f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!M.validPhone(f.phone.value)) { toast('Celular inválido'); return; }
      if (f.dataset.busy) return; f.dataset.busy = '1';
      let order;
      try { order = await M.storeSale({ name: f.name.value, phone: f.phone.value, sede: f.sede.value, total: Math.round((Number(f.total.value) || 0) * 100) / 100, payment: f.payment.value, detail: f.detail.value }); }
      catch (er) { delete f.dataset.busy; toast(er.message); return; }
      closeModal(); rerender();
      openModal('<h3>Venta registrada</h3><p>Comparte este código con el cliente para que gire la ruleta en la web:</p><div class="order-code">' + esc(order.id) + '</div>' +
        '<p class="fine" style="margin-top:12px">Compra N° ' + order.purchaseNumber + ' de ' + esc(order.customer.name) + '.</p>' +
        '<a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="https://wa.me/51' + esc(order.customer.phone) + '?text=' + encodeURIComponent('¡Gracias por tu compra en Suplementos MQG! Tu código para girar la ruleta es ' + order.id + '. Entra a nuestra web, sección Ruleta.') + '">Enviar código por WhatsApp</a>');
    });
  });

  // ================= CLIENTES =================
  let cq = '';
  views.clientes = function () {
    if (!M.isOwner()) { main().innerHTML = '<div class="ph"><div><h2>Consultar cliente</h2><p>Busca por celular para ver su Tarjeta MQG y canjear premios de la ruleta en tienda.</p></div></div>' + lookupHTML(); bindLookup(); return; }
    clientesOwner();
  };
  function lookupHTML() {
    return '<div class="panel lookup"><form class="bar" id="lkf"><input name="phone" inputmode="numeric" maxlength="12" placeholder="Celular del cliente (9 dígitos)" value="' + esc(lk.phone) + '" required><button class="tbtn tbtn--gold">Buscar</button><button type="button" class="tbtn" data-instore>+ Venta en tienda</button></form><div id="lkr"></div></div>';
  }
  const lk = { phone: '' };
  function bindLookup() {
    const go = async (phone) => {
      const box = $('#lkr'); if (!box) return;
      if (!M.validPhone(phone)) { box.innerHTML = '<p class="fine">Escribe un celular válido de 9 dígitos.</p>'; return; }
      lk.phone = M.normPhone(phone); box.innerHTML = '<p class="fine">Buscando…</p>';
      let c; try { c = await M.staffCustomer(lk.phone); } catch (er) { box.innerHTML = '<p class="form__msg err">' + esc(er.message) + '</p>'; return; }
      const done = c.purchases > 0 && c.purchases % 10 === 0 ? 10 : c.purchases % 10;
      const l = loyaltyAt(c.purchases);
      box.innerHTML = '<div class="lookup__card"><h3>' + esc(c.name || 'Cliente sin nombre') + ' <small class="muted">' + esc(c.phone) + '</small></h3>' +
        '<div>' + c.purchases + ' compra' + (c.purchases === 1 ? '' : 's') + ' · <span class="mini-stamps">' + Array.from({ length: 10 }, (_, i) => '<i class="' + (i < done ? 'on' : '') + (i === 4 || i === 9 ? ' r' : '') + '"></i>').join('') + '</span></div>' +
        '<div>Próxima compra: ' + (l ? '<span class="pill pill--warn">−' + l.pct + '% (' + l.label + ')</span>' : '<span class="muted">sin descuento de tarjeta</span>') + '</div>' +
        '<div><b>Premios de ruleta pendientes</b></div>' +
        (c.rewards.length ? c.rewards.map((r) => '<div class="rw-row"><span><b>' + esc(r.prize.label) + '</b><br><small class="muted">' + esc(r.code || '') + '</small></span><button class="tbtn tbtn--gold" data-redeem="' + esc(r.id) + '">Canjear en tienda</button></div>').join('') : '<p class="fine">No tiene premios pendientes.</p>') +
        '</div>';
    };
    $('#lkf').addEventListener('submit', (e) => { e.preventDefault(); go(e.target.phone.value); });
    if (lk.phone) go(lk.phone);
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-redeem]'); if (!b) return;
    if (!confirm('¿Marcar este premio como canjeado en tienda? Ya no se podrá usar en la web.')) return;
    b.disabled = true;
    try { await M.redeemReward(b.dataset.redeem); toast('Premio canjeado ✓'); rerender(); }
    catch (er) { b.disabled = false; toast(er.message); }
  });
  function clientesOwner() {
    const st = db().settings;
    let list = M.customers();
    if (cq) list = list.filter((c) => (c.name + ' ' + c.phone).toLowerCase().includes(cq.toLowerCase()));
    main().innerHTML = '<div class="ph"><div><h2>Clientes y fidelización</h2><p>Tarjeta MQG: 5ta compra −' + st.loyalty5 + '%, 10ma compra −' + st.loyalty10 + '%. Cada pedido no cancelado suma un sello.</p></div>' +
      '<div class="bar"><input id="cq" type="search" placeholder="Buscar nombre o celular" value="' + esc(cq) + '"><button class="tbtn tbtn--gold" data-instore>+ Venta en tienda</button><button class="tbtn" data-csv="clients">Exportar CSV</button></div></div>' +
      lookupHTML() + '<h3 class="sub">Todos los clientes</h3>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Sede</th><th class="n">Compras</th><th>Tarjeta</th><th>Próxima compra</th><th class="n">Total</th><th>Premios</th><th>Última</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map((c) => {
        const inCycle = c.orders % 10; const done = c.orders > 0 && inCycle === 0 ? 10 : inCycle;
        const l = M.loyaltyFor(c.phone); const rw = M.pendingRewards(c.phone);
        return '<tr><td class="pname"><b>' + esc(c.name) + '</b><small>' + esc(c.phone) + '</small></td><td>' + esc(sedeName(c.sede)) + '</td><td class="n">' + c.orders + '</td>' +
          '<td><span class="mini-stamps">' + Array.from({ length: 10 }, (_, i) => '<i class="' + (i < done ? 'on' : '') + (i === 4 || i === 9 ? ' r' : '') + '"></i>').join('') + '</span></td>' +
          '<td>' + (l ? '<span class="pill pill--warn">−' + l.pct + '% (' + l.label + ')</span>' : '<span class="muted">—</span>') + '</td>' +
          '<td class="n">' + money(c.spent) + '</td><td>' + (rw.length ? '<span class="pill pill--ok">' + rw.length + ' pendiente' + (rw.length > 1 ? 's' : '') + '</span>' : '<span class="muted">—</span>') + '</td>' +
          '<td>' + fmtDate(c.last) + '</td><td><a class="tbtn" style="display:inline-flex;align-items:center" target="_blank" rel="noopener" href="https://wa.me/51' + esc(c.phone) + '">WhatsApp</a></td></tr>';
      }).join('') : '<tr><td colspan="9" class="empty-row">Aún no hay clientes. Aparecerán con su primer pedido.</td></tr>') +
      '</tbody></table></div>';
    $('#cq').addEventListener('input', (e) => { cq = e.target.value; const pos = e.target.selectionStart; views.clientes(); const i = $('#cq'); i.focus(); i.setSelectionRange(pos, pos); });
    bindLookup();
  }

  // ================= EQUIPO (solo dueño) =================
  views.equipo = function () {
    main().innerHTML = '<div class="ph"><div><h2>Equipo</h2><p>Quién entra al panel y qué puede hacer. <b>Dueño</b>: todo. <b>Vendedor</b>: pedidos y stock de su sede, ventas en tienda, consultar clientes y canjear premios.</p></div></div>' +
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
      '<button class="tbtn tbtn--gold" data-draw>🎲 Sortear ganador</button><button class="tbtn" data-csv="raffle">Exportar CSV</button></div></div>' +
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
        '<div><button class="btn btn--gold btn--sm">Guardar ' + esc(s.name) + '</button></div></form></div>'; }).join('') + '</div>';
    $$('[data-sedef]').forEach((form) => {
      let cover = null;
      form.querySelector('[data-covfile]').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; cover = await fileToDataURL(f, 1200); form.querySelector('[data-cov]').src = cover; });
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); const s = db().sedes[form.dataset.sedef]; const f = e.target;
        if (cover && cover.startsWith('data:')) { try { cover = await M.uploadImage(cover, 'portada'); } catch (er) { toast(er.message); return; } }
        const wa = f.whatsapp.value.replace(/\D/g, '');
        if (wa.length < 9) { toast('Revisa el número de WhatsApp'); return; }
        Object.assign(s, { name: f.name.value.trim(), address: f.address.value.trim(), hours: f.hours.value.trim(), whatsapp: wa.length === 9 ? '51' + wa : wa, deliveryFee: Math.max(0, Number(f.deliveryFee.value) || 0), maps: f.maps.value.trim() });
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
      '<label>Tarjeta: 10ma compra (%)<input name="loyalty10" type="number" min="0" max="50" value="' + st.loyalty10 + '"></label></div>' +
      '<label>Instagram<input name="instagram" value="' + esc(st.instagram) + '"></label>' +
      (M.online ? '' : '<label>PIN del panel<input name="adminPin" value="' + esc(st.adminPin) + '" minlength="4" required></label>') +
      '<div><button class="btn btn--gold btn--sm">Guardar</button></div></form></div>' +
      (M.online
        ? '<div class="panel"><h3>Respaldo</h3><p class="fine">Los datos están en línea (Supabase) y se comparten entre ambas sedes. Igual puedes descargar una copia cuando quieras.</p>' +
          '<div class="bar"><button class="tbtn tbtn--gold" data-backup>Descargar respaldo (.json)</button></div></div>'
        : '<div class="panel"><h3>Respaldo</h3><p class="fine">Hoy los datos viven en este navegador. Descarga un respaldo con frecuencia y súbelo en otro equipo si cambias de computadora.</p>' +
          '<div class="bar"><button class="tbtn tbtn--gold" data-backup>Descargar respaldo (.json)</button><label class="tbtn" style="display:inline-flex;align-items:center;cursor:pointer">Restaurar respaldo<input type="file" accept="application/json" id="restore" hidden></label>' +
          '<button class="tbtn tbtn--danger" data-reset>Restablecer datos iniciales</button></div></div>');
    $('#cfg').addEventListener('submit', (e) => {
      e.preventDefault(); const f = e.target;
      ['firstPct', 'loyalty5', 'loyalty10'].forEach((k) => { st[k] = Math.max(0, Number(f[k].value) || 0); });
      st.instagram = f.instagram.value.trim(); if (f.adminPin) st.adminPin = f.adminPin.value.trim() || st.adminPin;
      M.save(); toast('Configuración guardada ✓');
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
    } else if (t.matches('[data-csv]')) exportCSV(t.dataset.csv);
  });

  // ---------- CSV ----------
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportCSV(kind) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    let rows = [];
    if (kind === 'raffle') { rows.push(['Nombre', 'Apellido', 'Celular', 'Sede', 'Mes', 'Fecha']); db().raffle.filter((r) => r.month === rmonth).forEach((r) => rows.push([r.nombre, r.apellido, r.phone, sedeName(r.sede), r.month, r.date])); }
    if (kind === 'orders') { rows.push(['Código', 'Fecha', 'Cliente', 'Celular', 'Sede', 'Entrega', 'Dirección', 'Pago', 'Productos', 'Regalos', 'Total', 'Estado']); db().orders.forEach((o) => rows.push([o.id, o.date, o.customer.name, o.customer.phone, sedeName(o.sede), o.mode, o.address, o.payment, o.items.map((i) => i.qty + 'x ' + i.name).join(' | '), o.gifts.join(' | '), o.total, o.status])); }
    if (kind === 'clients') { rows.push(['Nombre', 'Celular', 'Sede', 'Compras', 'Total gastado', 'Última compra']); M.customers().forEach((c) => rows.push([c.name, c.phone, sedeName(c.sede), c.orders, c.spent, c.last])); }
    download('mqg-' + kind + '.csv', '﻿' + rows.map((r) => r.map(q).join(',')).join('\n'), 'text/csv');
  }

  M.onChange(() => { if (!$('#app').hidden && $('#modal').hidden && !document.activeElement.closest('.cell-in, form')) rerender(); });
  if (!M.online && sessionStorage.getItem('mqg_admin') === '1') enter();
  if (M.online) {
    if (M.recoveryError) { $('#loginMsg').textContent = M.recoveryError; history.replaceState(null, '', location.pathname); }
    if (M.recovery) showPw(); else M.adminResume().then((ok) => { if (ok && !M.recovery) enter(); });
    M.onRecovery(showPw);
    // traer pedidos nuevos cada minuto y al volver a la pestaña (si no estás editando)
    const idle = () => ['dash', 'pedidos', 'productos', 'clientes'].includes(tab) && !$('#app').hidden && $('#modal').hidden && !(document.activeElement && document.activeElement.closest('.cell-in, form'));
    const refresh = () => { if (M.isAdmin && idle() && document.visibilityState === 'visible') M.adminLoad(true).catch(() => {}); };
    setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
  }
})();
