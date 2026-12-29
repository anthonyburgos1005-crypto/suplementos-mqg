/* Suplementos MQG — tienda */
(function () {
  const M = window.MQG;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = M.money;

  // ---------- estado del visitante ----------
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
  };
  const S = {
    sede: ls.get('mqg_sede', 'moquegua'),
    cart: ls.get('mqg_cart', []),
    combo: ls.get('mqg_combo', {}), burnerAll: '', comboAll: false,
    nfTab: 'cx', nfFam: '', nfOpt: {},
    phone: ls.get('mqg_phone', ''),
    cat: 'all', q: '', sort: 'top',
    spin: null, rot: 0, spinning: false
  };
  const saveCart = () => ls.set('mqg_cart', S.cart);

  const X = window.MQG_XMAS;       // decoración navideña (js/navidad.js)
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // ---------- helpers ----------
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400);
  }
  const db = () => M.db;
  const sedeName = (k) => (db().sedes[k] ? db().sedes[k].name : k);
  const waLink = (num, text) => 'https://wa.me/' + String(num).replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : '');
  const activeProducts = () => db().products.filter((p) => p.active);

  function stockLabel(p) {
    const n = M.availOf(p, S.sede);
    const other = S.sede === 'moquegua' ? 'ilo' : 'moquegua';
    if (n <= 0) {
      const o = M.availOf(p, other);
      return '<span class="stock stock--out">Agotado en ' + esc(sedeName(S.sede)) + (o > 0 ? ' · hay en ' + esc(sedeName(other)) : '') + '</span>';
    }
    if (n <= 3) return '<span class="stock stock--low">Últimas ' + n + ' en ' + esc(sedeName(S.sede)) + '</span>';
    return '<span class="stock">Disponible en ' + esc(sedeName(S.sede)) + '</span>';
  }

  // ---------- ticker, enlaces ----------
  function renderStatic() {
    const st = db().settings, sd = db().sedes;
    const xmas = X.on();
    const items = (xmas ? ['Felices fiestas de parte de la familia MQG', 'Regala fuerza esta Navidad'] : X.summer() ? ['Verano MQG: llega en tu mejor forma', 'Proteína + quemador americano con regalo'] : []).concat([
      'Promo Gym Rat · whey + creatina + barra',
      'Promo Maceta para el volumen',
      'Lúcete este verano',
      'Delivery gratis en Moquegua',
      'Ilo: delivery ' + (Number(sd.ilo.deliveryFee) ? money(sd.ilo.deliveryFee) : 'gratis'),
      st.firstPct + '% extra en tu 1ra compra web',
      'Proteína + quemador con regalo a elección',
      'Gira la ruleta con cada compra pagada',
      '5ta compra −' + st.loyalty5 + '% · 10ma compra −' + st.loyalty10 + '%',
      'Yape · Plin · Pago contra entrega',
      'Sorteo mensual: regístrate gratis'
    ]);
    const html = items.map((t) => '<span>' + esc(t) + '</span>').join('');
    $('#ticker').innerHTML = html + html;
    ['#igTop', '#igFoot', '#igRaffle'].forEach((s) => { $(s).href = M.igOf(S.sede); });
    $('#igTop').setAttribute('aria-label', 'Instagram de ' + sd[S.sede].name);
    $('#dniNote').hidden = !M.has05();
    // la ruleta, la tarjeta y el carrito aceptan celular o DNI
    const both = M.has14();
    $$('[data-idlabel]').forEach((e) => { e.textContent = both ? e.dataset.idlabel : e.dataset.idold; });
    ['#cardForm', '#spinForm'].forEach((s) => { $(s).phone.placeholder = both ? 'Celular o DNI' : '9XX XXX XXX'; });
    $('#heroFirst').textContent = '−' + st.firstPct + '%';
    $('#statProducts').textContent = activeProducts().length;
    $('#l5').textContent = st.loyalty5 + '%';
    $('#l10').textContent = st.loyalty10 + '%';
    $('#perkCard').textContent = '5ta compra −' + st.loyalty5 + '% · 10ma −' + st.loyalty10 + '%';
    $$('[data-stampmin]').forEach((e) => { e.textContent = M.stampMin() > 0 ? ' desde ' + money(M.stampMin()) : ''; });
    $('#feeMoq').textContent = Number(sd.moquegua.deliveryFee) ? money(sd.moquegua.deliveryFee) : 'GRATIS';
    $('#feeIlo').textContent = Number(sd.ilo.deliveryFee) ? money(sd.ilo.deliveryFee) : 'GRATIS';
    const [y, m] = st.raffleMonth.split('-');
    $('#raffleMonth').textContent = (MONTHS[Number(m) - 1] || '') + ' ' + y;
    $('#rafflePrize').textContent = st.rafflePrize;
    $('#waFloat').href = waLink(sd[S.sede].whatsapp, 'Hola Suplementos MQG ' + sd[S.sede].name + ', quiero hacer una consulta.');
    $$('.sede-switch button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.sede === S.sede)));
  }

  // ---------- catálogo ----------
  function renderChips() {
    const prods = activeProducts();
    const chips = [{ id: 'all', name: 'Todo', n: prods.length }].concat(
      M.CATS.map((c) => ({ id: c.id, name: c.name, n: prods.filter((p) => p.cat === c.id).length }))
    ).filter((c) => c.n > 0);
    $('#chips').innerHTML = chips.map((c) =>
      '<button class="chip" role="tab" data-cat="' + c.id + '" aria-selected="' + (S.cat === c.id) + '">' + esc(c.name) + ' <small>' + c.n + '</small></button>'
    ).join('');
  }

  // búsqueda: todas las palabras, sin tildes, y con las palabras que usa la gente
  const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\/]/g, '');
  const ALIAS = { whey: 'proteina', aisladas: 'proteina isolate', ganadores: 'ganador de peso masa volumen gainer', quemadores: 'quemador grasa definicion', preentrenos: 'preentreno pre entreno energia', aminoacidos: 'bcaa eaa amino recuperacion', creatinas: 'creatina creatine fuerza', salud: 'vitamina omega', snacks: 'barra brownie' };
  const productText = (p) => plain(p.name + ' ' + p.brand + ' ' + p.detail + ' ' + ((M.CATS.find((c) => c.id === p.cat) || {}).name || '') + ' ' + (ALIAS[p.cat] || ''));
  const packText = (pk) => plain('promo pack combo ' + pk.name + ' ' + (pk.tagline || '') + ' ' + pk.items.map((id) => { const p = M.product(id); return p ? p.name + ' ' + p.brand : ''; }).join(' '));
  const matches = (text, q) => plain(q).split(/\s+/).filter(Boolean).every((w) => text.includes(w) || (w.length > 4 && w.endsWith('s') && text.includes(w.slice(0, -1))));

  // buscador de la portada: resultados al escribir, con botón para agregar
  function renderHeroSearch() {
    const box = $('#hres'), q = $('#hq').value.trim();
    if (q.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
    const first = plain(q), rank = (t) => (plain(t).startsWith(first) ? 0 : plain(t).includes(first) ? 1 : 2);
    const prods = activeProducts().filter((p) => matches(productText(p), q)).sort((a, b) => rank(a.name) - rank(b.name) || (b.top ? 1 : 0) - (a.top ? 1 : 0));
    const packs = db().packs.filter((pk) => M.packLive(pk) && matches(packText(pk), q)).sort((a, b) => (a.group ? 1 : 0) - (b.group ? 1 : 0));
    const row = (img, name, sub, price, attr, view, off) => '<li><button type="button" class="hres__go" ' + view + '><img src="' + esc(img) + '" alt=""><span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></span></button><em>' + money(price) + '</em><button type="button" class="hres__add" ' + attr + (off ? ' disabled' : '') + ' aria-label="Agregar ' + esc(name) + ' al carrito">' + (off ? 'Agotado' : 'Agregar') + '</button></li>';
    box.innerHTML = !prods.length && !packs.length ? '<p>No encontramos “' + esc(q) + '”. Prueba con otra palabra: creatina, whey, ganador…</p>'
      : (prods.length ? '<h4>Productos <small>' + prods.length + '</small></h4><ul>' + prods.slice(0, 5).map((p) => row(p.thumb || p.img, p.name, (p.brand ? p.brand + ' · ' : '') + p.detail, M.unitPrice(p), 'data-add="' + esc(p.id) + '"', 'data-view="' + esc(p.id) + '"', M.availOf(p, S.sede) <= 0)).join('') + '</ul>' : '') +
        (packs.length ? '<h4>Promos y combos <small>' + packs.length + '</small></h4><ul>' + packs.slice(0, 3).map((pk) => { const p0 = M.product(pk.items[0]) || {}, big = pk.image || pk.sheet; return row(p0.thumb || p0.img || '', pk.name, pk.gift ? 'Regalo: ' + pk.gift : pk.tagline || '', pk.price, 'data-addpack="' + esc(pk.id) + '"', big ? (pk.image ? 'data-flyer="' + esc(pk.id) + '"' : 'data-nfsheet="' + esc(big) + '"') : 'data-addpack="' + esc(pk.id) + '"', M.packStock(pk, S.sede) <= 0); }).join('') + '</ul>' : '') +
        (prods.length > 5 ? '<button type="submit" class="hres__all">Ver los ' + prods.length + ' productos</button>' : '');
    box.hidden = false;
  }

  function filtered() {
    let list = activeProducts().filter((p) => S.cat === 'all' || p.cat === S.cat);
    if (S.q.trim()) list = list.filter((p) => matches(productText(p), S.q));
    const u = M.unitPrice;
    const inStock = (p) => (M.availOf(p, S.sede) > 0 ? 0 : 1);
    if (S.sort === 'asc') list.sort((a, b) => u(a) - u(b));
    else if (S.sort === 'desc') list.sort((a, b) => u(b) - u(a));
    else if (S.sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (S.sort === 'promo') list = list.filter((p) => p.promo && p.promo < p.price || p.gift);
    else list.sort((a, b) => inStock(a) - inStock(b) || (b.top - a.top) || ((b.promo ? 1 : 0) - (a.promo ? 1 : 0)));
    return list;
  }

  function cardHTML(p) {
    const promo = p.promo && p.promo < p.price;
    const out = M.availOf(p, S.sede) <= 0;
    const flags = [];
    if (promo) flags.push('<span class="flag flag--promo">−' + Math.round((1 - p.promo / p.price) * 100) + '%</span>');
    if (p.gift) flags.push('<span class="flag flag--gift">+ Regalo</span>');
    if (p.top && !promo) flags.push('<span class="flag flag--top">Top</span>');
    return '<article class="pcard reveal" data-id="' + esc(p.id) + '">' +
      '<div class="pcard__flags">' + flags.join('') + '</div>' +
      '<button class="pcard__img" data-view="' + esc(p.id) + '" aria-label="Ver ' + esc(p.name) + '"><img loading="lazy" src="' + esc(p.thumb || p.img) + '" alt="' + esc(p.name) + '"></button>' +
      '<div class="pcard__body">' +
      (p.brand ? '<span class="pcard__brand">' + esc(p.brand) + '</span>' : '') +
      '<h3 class="pcard__name">' + esc(p.name) + '</h3>' +
      '<span class="pcard__detail">' + esc(p.detail) + '</span>' +
      '<div class="prices"><span class="price">' + money(M.unitPrice(p)) + '</span>' + (promo ? '<span class="price-old">' + money(p.price) + '</span>' : '') + '</div>' +
      (db().settings.firstPct > 0 ? '<span class="first">1ra compra web: ' + money(M.firstPrice(p)) + '</span>' : '') +
      stockLabel(p) +
      '<button class="btn btn--gold btn--sm pcard__add" data-add="' + esc(p.id) + '"' + (out ? ' disabled' : '') + '>' + (out ? 'Agotado' : 'Agregar') + '</button>' +
      '</div></article>';
  }

  function renderGrid() {
    const list = filtered();
    const cat = M.CATS.find((c) => c.id === S.cat);
    $('#resultMeta').textContent = list.length + ' producto' + (list.length === 1 ? '' : 's') + (cat ? ' en ' + cat.name : '') + ' · ' + (M.stockFree() ? 'precios' : 'precios y stock') + ' de ' + sedeName(S.sede);
    $('#grid').innerHTML = list.length ? list.map(cardHTML).join('') : '<div class="empty" style="grid-column:1/-1">No encontramos productos con “' + esc(S.q) + '”. Prueba con otra palabra o escríbenos por WhatsApp.</div>';
    observeReveal();
  }

  // promo con fecha de fin: "Solo hasta el 31 de enero"
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const untilTxt = (pk) => (pk.to ? '<span class="until">' + (pk.to === M.todayPE() ? 'Último día: hoy' : 'Solo hasta el ' + Number(pk.to.slice(8)) + ' de ' + MES[Number(pk.to.slice(5, 7)) - 1]) + '</span>' : '');

  // ---------- packs y regalos ----------
  function renderPacks() {
    const all = db().packs.filter((p) => M.packLive(p) && !p.group);   // los combos de Verano Fitness van en su propia sección
    const featured = all.filter((p) => p.featured);
    const packs = all.filter((p) => !p.featured);
    $('#promoBento').hidden = !featured.length; $('#packsSub').hidden = !featured.length || !packs.length;
    $('#packsGrid').classList.toggle('packs--flyers', packs.some((pk) => pk.image));
    // si todas las promos traen el mismo regalo, se dice una sola vez arriba
    const g1 = packs.length > 2 && packs.every((pk) => pk.gift && pk.gift === packs[0].gift) ? packs[0].gift : '';
    $('#packsGift').hidden = !g1; $('#packsGift').innerHTML = g1 ? '<span>🎁</span><div><b>Todas las promos traen de regalo</b>' + esc(g1) + '</div>' : '';
    $('#promoBento').innerHTML = featured.map((pk, i) => {
      const items = pk.items.map(M.product).filter(Boolean);
      const reg = M.packShown(pk);
      const save = reg - pk.price;
      const pct = reg > 0 ? Math.round(save / reg * 100) : 0;
      const st = M.packStock(pk, S.sede);
      return '<article class="promo promo--' + esc(pk.theme || 'gold') + (i === 0 ? ' promo--big' : '') + ' reveal">' +
        '<div class="promo__top"><span class="promo__badge">' + esc(pk.badge || 'Promo') + '</span>' + (pct > 0 ? '<span class="promo__pct">−' + pct + '%</span>' : '') + '</div>' +
        '<h3 class="promo__name">' + esc(pk.name) + '</h3>' +
        '<p class="promo__tag">' + esc(pk.tagline || '') + '</p>' + untilTxt(pk) +
        '<div class="promo__art" aria-hidden="true">' + items.slice(0, 3).map((p, k) => '<img loading="lazy" style="--k:' + k + '" src="' + esc(i === 0 ? p.img : p.thumb) + '" alt="">').join('') + '</div>' +
        '<ul class="promo__list">' + items.map((p) => '<li>' + esc(p.name) + '</li>').join('') + (pk.extras || []).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
        (pk.gift ? '<span class="promo__gift">🎁 ' + esc(pk.gift) + '</span>' : '') +
        '<div class="promo__foot"><div><span class="promo__old">' + money(reg) + '</span><span class="promo__price">' + money(pk.price) + '</span>' +
        (save > 0 ? '<span class="promo__save">Ahorras ' + money(save) + '</span>' : '') + '</div>' +
        '<button class="btn btn--dark" data-addpack="' + esc(pk.id) + '"' + (st <= 0 ? ' disabled' : '') + '>' + (st <= 0 ? 'Agotado' : 'Lo quiero') + '</button></div>' +
        '</article>';
    }).join('');
    $('#packsGrid').innerHTML = packs.map((pk) => {
      const items = pk.items.map(M.product).filter(Boolean);
      const reg = M.packShown(pk);
      const save = reg - pk.price;
      const st = M.packStock(pk, S.sede);
      return '<article class="pack reveal' + (pk.image ? ' pack--flyer' : '') + '">' +
        (pk.image ? '<button type="button" class="pack__flyer" data-flyer="' + esc(pk.id) + '" aria-label="Ver la promo en grande"><img loading="lazy" src="' + esc(pk.image) + '" alt="' + esc(pk.name) + '"></button>'
          : '<div class="pack__imgs">' + items.map((p) => '<img loading="lazy" src="' + esc(p.thumb) + '" alt="' + esc(p.name) + '">').join('') + '</div>') +
        '<div><h3>' + esc(pk.name) + '</h3><p class="pack__tag">' + esc(pk.tagline || '') + '</p>' + untilTxt(pk) + '</div>' +
        '<ul>' + items.map((p) => '<li>' + esc(p.name) + ' <span class="muted">· ' + esc(p.detail) + '</span></li>').join('') + (pk.extras || []).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
        (pk.gift && !g1 ? '<span class="pack__gift">🎁 Regalo: ' + esc(pk.gift) + '</span>' : '') +
        '<div class="pack__foot"><div><div class="prices" style="padding:0"><span class="price">' + money(pk.price) + '</span><span class="price-old">' + money(reg) + '</span></div>' +
        (save > 0 ? '<span class="save">Ahorras ' + money(save) + '</span>' : '') + '</div>' +
        '<button class="btn btn--gold btn--sm" data-addpack="' + esc(pk.id) + '"' + (st <= 0 ? ' disabled' : '') + '>' + (st <= 0 ? 'Agotado en ' + esc(sedeName(S.sede)) : 'Agregar pack') + '</button></div>' +
        '</article>';
    }).join('');
    const st = db().settings;
    const rules = [];
    if (st.giftThreshold > 0 && st.thresholdGift) rules.push(['🎁', 'Compra +' + money(st.giftThreshold), 'y llévate ' + st.thresholdGift + ' gratis.']);
    const sm = M.smartCfg();
    if (sm) rules.push(['−', 'Arma tu propio combo', 'Agrega productos sueltos: si forman una promo pagas el precio de la promo, y si no, desde ' + money(sm.min) + ' te descontamos ' + money(sm.off) + '.']);
    if (st.packAddon) rules.unshift(['＋', 'Agrega S/ 10', st.packAddon.replace(/^Agregando S\/ ?10 a tu compra /i, '').replace(/^./, (c) => c.toUpperCase())]);
    rules.push(['★', 'Regalos por producto', 'Los productos con la etiqueta “+ Regalo” incluyen un obsequio.']);
    rules.push(['⟳', 'Ruleta en cada compra', 'Se activa cuando confirmamos tu pago: descuentos y regalos para el siguiente.']);
    $('#giftRules').innerHTML = rules.map((r) => '<div class="gift-rule"><span class="gift-rule__i">' + r[0] + '</span><div><b>' + esc(r[1]) + '</b>' + esc(r[2]) + '</div></div>').join('');
    observeReveal();
  }

  // ---------- Verano Fitness: combos con creatina ----------
  const nfPacks = (g) => db().packs.filter((p) => M.packLive(p) && p.group === g && p.items.every((id) => M.product(id) && M.product(id).active !== false));
  const nfFams = (list) => list.reduce((a, p) => (a.includes(p.fam) ? a : a.concat(p.fam)), []);
  const nfBtn = (pk, label) => { const st = M.packStock(pk, S.sede); return '<button class="btn btn--gold btn--sm" data-addpack="' + esc(pk.id) + '"' + (st <= 0 ? ' disabled>Agotado en ' + esc(sedeName(S.sede)) : '>' + label) + '</button>'; };
  // nombre corto de la creatina de un combo 1/2: "Ultimate 120 g"
  const nfCrea = (pk) => String(pk.name).split(' + creatina ')[1] || (M.product(pk.items[1]) || {}).name || '';
  // tarjeta de una proteína con su Combo 1 y Combo 2 (cada combo: 2 creatinas a escoger)
  function nfRow(base, list) {
    const p = M.product(base);
    const box = (tier) => {
      const opts = list.filter((pk) => Number(pk.tier) === tier);
      if (!opts.length) return '';
      const key = base + '-' + tier;
      let pk = opts.find((o) => o.id === S.nfOpt[key]);
      if (!pk) pk = opts.find((o) => M.packStock(o, S.sede) > 0) || opts[0];
      const reg = M.packShown(pk);
      return '<div class="nfx__c"><h4>Combo ' + tier + '</h4><p>Escoge tu creatina · shaker de regalo</p>' +
        '<div class="nfx__opts" role="radiogroup" aria-label="Creatina del combo ' + tier + '">' + opts.map((o) => { const c = M.product(o.items[1]); const out = M.packStock(o, S.sede) <= 0;
          return '<label class="' + (out ? 'is-out' : '') + '"><input type="radio" name="nf-' + esc(key) + '" value="' + esc(o.id) + '" data-nfopt="' + esc(key) + '"' + (o.id === pk.id ? ' checked' : '') + '><span><img loading="lazy" src="' + esc(c.thumb) + '" alt=""><b>' + esc(nfCrea(o)) + '</b><small>' + esc(c.brand) + (out ? ' · agotada' : '') + '</small></span></label>'; }).join('') + '</div>' +
        '<div class="nfx__foot"><div>' + (reg > pk.price ? '<s>' + money(reg) + '</s>' : '') + '<b>' + money(pk.price) + '</b>' + untilTxt(pk) + '</div>' + nfBtn(pk, 'Lo quiero') + '</div></div>';
    };
    const stp = M.availOf(p, S.sede);
    return '<article class="nfx reveal" data-nfrow="' + esc(base) + '"><div class="nfx__p"><img loading="lazy" src="' + esc(p.thumb) + '" alt="' + esc(p.name) + '"><div><small>' + esc(p.brand) + '</small><h3>' + esc(list[0].fam) + ' <span>' + esc(list[0].size || '') + '</span></h3><span class="nfx__d">' + esc(p.detail) + '</span>' +
      '<div class="nfx__solo"><span>Solo <b>' + money(M.unitPrice(p)) + '</b></span><button class="btn btn--ghost btn--sm" data-add="' + esc(p.id) + '"' + (stp <= 0 ? ' disabled>Agotado' : '>Agregar solo') + '</button></div></div></div>' + box(1) + box(2) + '</article>';
  }
  function renderNavfit() {
    const sec = $('#navfit'); if (!sec) return;
    const cx = nfPacks('cx'), cg = nfPacks('cg');
    sec.hidden = !cx.length && !cg.length;
    $$('[href="#navfit"]').forEach((a) => { a.hidden = sec.hidden; });
    if (sec.hidden) return;
    if (!cx.length) S.nfTab = 'cg'; else if (!cg.length) S.nfTab = 'cx';
    $$('[data-nftab]').forEach((b) => { b.setAttribute('aria-selected', b.dataset.nftab === S.nfTab); b.hidden = !(b.dataset.nftab === 'cx' ? cx : cg).length; });
    const list = S.nfTab === 'cx' ? cx : cg, fams = nfFams(list);
    if (!fams.includes(S.nfFam)) S.nfFam = fams[0];
    const mine = list.filter((p) => p.fam === S.nfFam);
    $('#nfFams').innerHTML = fams.map((f) => '<button class="chip" role="tab" data-nffam="' + esc(f) + '" aria-selected="' + (f === S.nfFam) + '">' + esc(f) + '</button>').join('');
    const sheet = mine[0] && mine[0].sheet;
    const gift = mine.length && mine.every((p) => p.gift === mine[0].gift) ? mine[0].gift : '';
    $('#nfInfo').innerHTML = (gift ? '<span class="nf-gift">🎁 ' + (S.nfTab === 'cg' ? 'Todos traen de regalo: ' : 'Regalo: ') + '<b>' + esc(gift) + '</b></span>' : '') +
      (sheet ? '<button class="btn btn--ghost btn--sm" data-nfsheet="' + esc(sheet) + '">Ver flyer</button>' : '');
    const body = $('#nfBody');
    if (S.nfTab === 'cx') {
      const bases = mine.reduce((a, p) => (a.includes(p.items[0]) ? a : a.concat(p.items[0])), []);
      body.className = 'nfx-list';
      body.innerHTML = bases.map((b) => nfRow(b, mine.filter((p) => p.items[0] === b))).join('');
    } else {
      body.className = 'nfg-grid';
      body.innerHTML = mine.map((pk) => { const a = M.product(pk.items[0]), c = M.product(pk.items[1]);
        return '<article class="nfg reveal"><div class="nfg__im"><img loading="lazy" src="' + esc(a.thumb) + '" alt="' + esc(a.name) + '"><span aria-hidden="true">+</span><img loading="lazy" src="' + esc(c.thumb) + '" alt="' + esc(c.name) + '"></div>' +
          '<h3>' + esc(String(pk.name).split(' + ').slice(1).join(' + ') || c.name) + '</h3><small>' + esc(pk.fam) + ' + ' + esc(c.detail) + '</small><div class="nfg__foot"><b>' + money(pk.price) + '</b>' + nfBtn(pk, 'Agregar') + '</div></article>'; }).join('');
    }
    observeReveal();
  }

  // ---------- promos de verano: proteína + quemador ----------
  function comboSel(p, burners, gifts) {
    const s = S.combo[p.id] || {};
    const burner = burners.some((b) => b.id === s.burner) ? s.burner : (S.burnerAll || burners[0].id);
    return { burner, gift: gifts.includes(s.gift) ? s.gift : gifts[0] || '' };
  }
  function comboCard(p, burners, gifts) {
    const sel = comboSel(p, burners, gifts);
    const k = M.comboOf({ id: p.id, burner: sel.burner, gift: sel.gift });
    if (!k) return '';
    const st = M.lineStock({ kind: 'combo', id: p.id, burner: sel.burner }, S.sede);
    return '<article class="combo reveal" data-combo="' + esc(p.id) + '">' +
      '<div class="combo__imgs"><img loading="lazy" class="combo__p" src="' + esc(p.thumb) + '" alt="' + esc(p.name) + '"><span class="combo__plus" aria-hidden="true">+</span><img loading="lazy" class="combo__b" src="' + esc(k.b.thumb) + '" alt="' + esc(k.b.name) + '"></div>' +
      '<p class="combo__brand">' + esc(p.brand) + '</p><h3 class="combo__name">' + esc(p.name) + '</h3><p class="combo__det">' + esc(p.detail) + ' · ' + money(p.price) + '</p>' +
      '<label class="combo__lbl">Tu quemador<select data-cburner="' + esc(p.id) + '">' + burners.map((b) => '<option value="' + esc(b.id) + '"' + (b.id === sel.burner ? ' selected' : '') + '>' + esc(b.p.name) + ' · ' + money(b.p.price) + '</option>').join('') + '</select></label>' +
      (gifts.length ? '<div class="combo__gifts" role="radiogroup" aria-label="Tu regalo"><span>Tu regalo</span>' + gifts.map((g) => '<label><input type="radio" name="g-' + esc(p.id) + '" value="' + esc(g) + '" data-cgift="' + esc(p.id) + '"' + (g === sel.gift ? ' checked' : '') + '><span>' + esc(g) + '</span></label>').join('') + '</div>' : '') +
      '<div class="combo__foot"><div><span class="combo__old">' + money(k.regular) + '</span><span class="combo__price">' + money(k.price) + '</span><span class="combo__save">Ahorras ' + money(k.regular - k.price) + '</span></div>' +
      '<button class="btn btn--gold btn--sm" data-addcombo="' + esc(p.id) + '"' + (st <= 0 ? ' disabled' : '') + '>' + (st <= 0 ? 'Agotado en ' + esc(sedeName(S.sede)) : 'Lo quiero') + '</button></div></article>';
  }
  function renderCombos() {
    const cb = M.comboCfg(), sec = $('#verano');
    const prots = cb ? (cb.proteins || []).map(M.product).filter((p) => p && p.active !== false) : [];
    const burners = cb ? (cb.burners || []).map((b) => Object.assign({ p: M.product(b.id) }, b)).filter((b) => b.p && b.p.active !== false) : [];
    sec.hidden = !prots.length || !burners.length;
    $$('[href="#verano"]').forEach((a) => { a.hidden = sec.hidden; });
    if (sec.hidden) return;
    const gifts = cb.gifts || [];
    const off = Math.max(...burners.map((b) => Number(b.off) || 0));
    const other = burners.filter((b) => (Number(b.off) || 0) !== off);
    $('#comboLead').innerHTML = 'Elige tu proteína, escoge tu quemador' + (gifts.length ? ' y llévate de regalo <b>' + esc(gifts.join(', ').replace(/, ([^,]*)$/, ' o $1')) + '</b>' : '') +
      '. Te descontamos <b>' + money(off) + '</b>' + (other.length ? ' (' + other.map((b) => money(b.off) + ' con ' + esc(b.p.name)).join(', ') + ')' : '') + '.';
    $('#burners').innerHTML = burners.map((b) => '<button class="burner' + (S.burnerAll === b.id ? ' is-on' : '') + '" data-allburner="' + esc(b.id) + '" aria-pressed="' + (S.burnerAll === b.id) + '">' +
      '<img loading="lazy" src="' + esc(b.p.thumb) + '" alt=""><span><b>' + esc(b.p.name) + '</b><small>' + esc(b.p.brand) + ' · ' + money(b.p.price) + '</small></span>' + (b.us ? '<i>Americano</i>' : '') + '</button>').join('');
    const show = S.comboAll ? prots : prots.slice(0, 8);
    $('#combos').innerHTML = show.map((p) => comboCard(p, burners, gifts)).join('');
    const more = $('#combosMore');
    more.hidden = show.length >= prots.length;
    more.textContent = 'Ver las ' + prots.length + ' proteínas';
    observeReveal();
  }
  function comboFromCard(pid) {
    const cb = M.comboCfg(); if (!cb) return null;
    const burners = (cb.burners || []).filter((b) => M.product(b.id)), gifts = cb.gifts || [];
    return Object.assign({ kind: 'combo', id: pid }, comboSel(M.product(pid), burners, gifts));
  }

  // ---------- sedes ----------
  function renderSedes() {
    const ic = {
      pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
      clock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      truck: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/></svg>',
      wa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 1-13.4 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12Z"/></svg>'
    };
    $('#sedesGrid').innerHTML = ['moquegua', 'ilo'].map((k) => {
      const s = db().sedes[k];
      const fee = Number(s.deliveryFee) ? 'Delivery ' + money(s.deliveryFee) : 'Delivery GRATIS';
      return '<article class="sede reveal' + (k === S.sede ? ' sede--active' : '') + '">' +
        '<div class="sede__cover"><img loading="lazy" src="' + esc(s.cover) + '" alt="">' +
        '<div class="sede__name"><img src="img/logo.jpg" alt=""><div><span class="tag' + (k === S.sede ? ' tag--gold' : '') + '">' + (k === S.sede ? 'Tu sede' : 'Sede') + '</span><h3>' + esc(s.name) + '</h3></div></div></div>' +
        '<div class="sede__body">' +
        '<div class="sede__row">' + ic.pin + '<span>' + esc(/por confirmar/i.test(s.address || '') || !s.address ? 'Pide la ubicación por WhatsApp' : s.address) + '</span></div>' +
        '<div class="sede__row">' + ic.clock + '<span>' + esc(s.hours) + '</span></div>' +
        '<div class="sede__row">' + ic.truck + '<span>' + esc(fee) + ' · Recojo en tienda</span></div>' +
        '<div class="sede__row">' + ic.wa + '<span>WhatsApp: +' + esc(String(s.whatsapp).replace(/\D/g, '')) + '</span></div>' +
        '<div class="sede__actions"><a class="btn btn--wa btn--sm" target="_blank" rel="noopener" href="' + esc(waLink(s.whatsapp, 'Hola Suplementos MQG ' + s.name + ' 👋')) + '">WhatsApp ' + esc(s.name) + '</a>' +
        '<a class="btn btn--ghost btn--sm" target="_blank" rel="noopener" href="' + esc(s.maps) + '">Cómo llegar</a>' +
        '<a class="btn btn--ghost btn--sm" target="_blank" rel="noopener" href="' + esc(M.igOf(k)) + '">Instagram</a>' +
        (k !== S.sede ? '<button class="btn btn--ghost btn--sm" data-setsede="' + k + '">Comprar aquí</button>' : '') + '</div>' +
        '</div></article>';
    }).join('');
    observeReveal();
  }

  // al entrar por primera vez: ¿Moquegua o Ilo? (así el stock y el delivery son los de su ciudad)
  function askSede() {
    const opt = (k) => { const s = db().sedes[k]; if (!s) return ''; const fee = Number(s.deliveryFee) ? 'Delivery ' + money(s.deliveryFee) : 'Delivery GRATIS';
      return '<button type="button" class="sedepick__opt" data-pick="' + k + '"><img src="' + esc(s.cover) + '" alt=""><span><small>Sede</small><b>' + esc(s.name) + '</b><em>' + esc(fee) + ' · Recojo en tienda</em></span><i aria-hidden="true">→</i></button>'; };
    openModal('<div class="sedepick"><img class="sedepick__logo" src="img/logo.jpg" alt=""><h3>¿Dónde vas a comprar?</h3><p>Elige tu sede para ver el <b>stock</b> y el <b>delivery</b> de tu ciudad. Puedes cambiarla cuando quieras en la parte de arriba.</p><div class="sedepick__opts">' + ['moquegua', 'ilo'].map(opt).join('') + '</div></div>', 'modal__box--sede');
  }

  // ---------- modal ----------
  function openModal(html, cls) {
    const m = $('#modal'), box = $('#modalBox');
    box.className = 'modal__box' + (cls ? ' ' + cls : '');
    box.innerHTML = '<button class="x" data-close aria-label="Cerrar">✕</button>' + html;
    m.hidden = false; document.body.style.overflow = 'hidden';
    const f = box.querySelector('input,button:not(.x)'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 50);
  }
  function closeModal() { $('#modal').hidden = true; if (!$('#drawer').classList.contains('open')) document.body.style.overflow = ''; }

  function viewProduct(id) {
    const p = M.product(id); if (!p) return;
    const promo = p.promo && p.promo < p.price;
    const cat = M.CATS.find((c) => c.id === p.cat);
    const out = M.availOf(p, S.sede) <= 0;
    openModal('<div class="pd"><div class="pd__img"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '"></div>' +
      '<div class="pd__info">' +
      '<span class="pcard__brand">' + esc((p.brand ? p.brand + ' · ' : '') + (cat ? cat.name : '')) + '</span>' +
      '<h3>' + esc(p.name) + '</h3><span class="pcard__detail">' + esc(p.detail) + '</span>' +
      '<div class="pd__pricebox">' +
      '<div class="row"><span>Precio regular</span><b' + (promo ? ' style="text-decoration:line-through;color:var(--dim)"' : '') + '>' + money(p.price) + '</b></div>' +
      (promo ? '<div class="row"><span>Precio promocional</span><b style="color:var(--hot)">' + money(p.promo) + '</b></div>' : '') +
      (db().settings.firstPct > 0 ? '<div class="row row--first"><span>Tu 1ra compra por la web</span><b>' + money(M.firstPrice(p)) + '</b></div>' : '') +
      '</div>' +
      (p.gift ? '<span class="pack__gift">🎁 Incluye regalo: ' + esc(p.gift) + '</span>' : '') +
      '<div class="pd__sedes">' + ['moquegua', 'ilo'].map((k) => { const n = M.availOf(p, k); return '<div class="pd__sede"><b>' + esc(sedeName(k)) + '</b>' + (n > 0 ? (n <= 3 ? 'Últimas ' + n : 'Disponible') : '<span style="color:var(--hot)">Agotado</span>') + '</div>'; }).join('') + '</div>' +
      '<button class="btn btn--gold btn--block" data-add="' + esc(p.id) + '" data-closeafter' + (out ? ' disabled' : '') + '>' + (out ? 'Agotado en ' + esc(sedeName(S.sede)) : 'Agregar al carrito · ' + money(M.unitPrice(p))) + '</button>' +
      '<a class="btn btn--ghost btn--block" target="_blank" rel="noopener" href="' + esc(waLink(db().sedes[S.sede].whatsapp, 'Hola, quiero info de ' + p.name + ' (' + p.detail + ')')) + '">Consultar por WhatsApp</a>' +
      '</div></div>');
  }

  // ---------- carrito ----------
  function cartQty() { return S.cart.reduce((s, c) => s + c.qty, 0); }
  const sameItem = (a, b) => a.kind === b.kind && a.id === b.id && (a.burner || '') === (b.burner || '') && (a.gift || '') === (b.gift || '');
  function addToCart(kind, id, extra) {
    const item = Object.assign({ kind, id }, extra || {});
    const found = S.cart.find((c) => sameItem(c, item));
    const max = M.lineStock(item, S.sede);
    const cur = found ? found.qty : 0;
    if (cur + 1 > max) { toast('No hay más stock en ' + sedeName(S.sede)); return; }
    if (found) found.qty++; else S.cart.push(Object.assign(item, { qty: 1 }));
    saveCart(); renderCart();
    const n = $('#cartCount'); n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump');
    toast('Agregado al carrito ✓');
  }
  function setQty(i, d) {
    const c = S.cart[i]; if (!c) return;
    const max = M.lineStock(c, S.sede);
    c.qty += d;
    if (d > 0 && c.qty > max) { c.qty = Math.max(1, max); toast('Stock máximo en ' + sedeName(S.sede)); }
    if (c.qty <= 0) S.cart.splice(i, 1);
    saveCart(); renderCart();
  }

  const COMPLEMENT = {
    whey: ['creatinas', 'snacks', 'preentrenos'], aisladas: ['creatinas', 'quemadores', 'snacks'],
    ganadores: ['creatinas', 'snacks', 'whey'], creatinas: ['whey', 'preentrenos', 'snacks'],
    aminoacidos: ['preentrenos', 'creatinas', 'snacks'], quemadores: ['aisladas', 'aminoacidos', 'snacks'],
    preentrenos: ['aminoacidos', 'creatinas', 'snacks'], salud: ['salud', 'whey', 'snacks'],
    snacks: ['whey', 'creatinas', 'snacks']
  };
  function recommendations() {
    const inCart = new Set();
    const cats = [];
    S.cart.forEach((c) => {
      M.itemIds(c).forEach((id) => { inCart.add(id); const p = M.product(id); if (p && !cats.includes(p.cat)) cats.push(p.cat); });
    });
    const want = [];
    cats.forEach((c) => (COMPLEMENT[c] || []).forEach((x) => { if (!want.includes(x)) want.push(x); }));
    if (!want.length) want.push('whey', 'creatinas', 'snacks');
    const pool = activeProducts().filter((p) => !inCart.has(p.id) && M.availOf(p, S.sede) > 0);
    const out = [];
    want.forEach((cat) => {
      if (out.length >= 3) return;
      const cand = pool.filter((p) => p.cat === cat && !out.includes(p))
        .sort((a, b) => (b.top - a.top) || ((b.promo ? 1 : 0) - (a.promo ? 1 : 0)) || (M.unitPrice(a) - M.unitPrice(b)));
      if (cand[0]) out.push(cand[0]);
    });
    return out;
  }

  // descuento inteligente: qué ganó y qué le falta para ganar más
  function smartBox(q) {
    let h = '';
    const won = q.smart || { off: 0 }, hint = M.smartHint(S.cart, S.sede);
    if (won.off > 0) h += '<div class="boost boost--ok"><p>' + (won.matches.length ? '¡Armaste una promo! Te descontamos <b>' + money(won.off) + '</b> 🎉' : '¡Descuento ganado! <b>−' + money(won.off) + '</b> por juntar productos 🎉') + '</p></div>';
    if (hint && hint.pack) {
      const k = hint.pack;
      h += '<div class="boost boost--add"><img src="' + esc(k.p.thumb || k.p.img) + '" alt=""><p>Agrega <b>' + esc(k.p.name + ' · ' + k.p.detail) + '</b> y se arma una promo: ahorras <b>' + money(k.save) + '</b>' + (k.gift ? ' y ganas regalo 🎁' : '') + '</p><button class="btn btn--gold btn--sm" data-add="' + esc(k.p.id) + '">Agregar</button></div>';
    }
    if (hint && hint.amount && (hint.amount.missing > 0 || hint.amount.units > 0)) {
      const a = hint.amount;
      h += '<div class="boost"><p>' + (a.missing > 0 ? 'Te faltan <b>' + money(a.missing) + '</b>' + (a.units > 0 ? ' y otro producto' : '') : 'Agrega <b>otro producto</b>') + ' para ganar <b>−' + money(a.off) + '</b> de descuento</p><div class="progress"><span style="width:' + a.pct + '%"></span></div></div>';
    }
    return h;
  }

  function renderCart() {
    $('#cartCount').textContent = cartQty();
    const body = $('#cartBody'), foot = $('#cartFoot');
    if (M.status() === 'ready' || M.status() === 'local') {
      const gone = S.cart.filter((c) => c.kind === 'pack' && !(M.pack(c.id) && M.packLive(M.pack(c.id))));
      if (gone.length) { S.cart = S.cart.filter((c) => !gone.includes(c)); saveCart(); toast('Quitamos de tu carrito una promo que ya terminó'); }
    }
    if (!S.cart.length) {
      body.innerHTML = '<div class="cart-empty"><b>Tu carrito está vacío</b>Agrega tus suplementos y aquí verás tus descuentos, regalos y ahorro total.</div>' +
        '<div class="recos"><h4>Lo más pedido</h4><div class="recos__row">' + recommendations().map(recoHTML).join('') + '</div></div>';
      foot.innerHTML = '<a href="#catalogo" class="btn btn--gold btn--block" data-close>Ir al catálogo</a>';
      return;
    }
    const q = M.quote(S.cart, { sede: S.sede, phone: S.phone, mode: 'delivery' });
    const st = db().settings;
    let h = '';
    h += '<label class="cart-phone"><span>📱</span><input id="cartPhone" inputmode="numeric" maxlength="12" placeholder="' + (M.has14() ? 'Tu celular o DNI para tus descuentos' : 'Tu celular para aplicar descuentos') + '" value="' + esc(S.phoneDraft != null ? S.phoneDraft : S.phone) + '"></label>';
    h += q.lines.map((l, i) => {
      const warn = l.qty > l.stock ? '<div class="line__warn">Solo ' + l.stock + ' en ' + esc(sedeName(S.sede)) + '</div>' : '';
      return '<div class="line"><img src="' + esc(l.img) + '" alt="">' +
        '<div><div class="line__name">' + esc(l.name) + '</div><div class="line__meta">' + esc(l.kind === 'pack' ? 'Pack' : l.kind === 'combo' ? 'Promo de verano · regalo: ' + (l.gift || '—') : l.detail || '') + '</div>' + warn + '</div>' +
        '<div class="line__right"><span class="line__price">' + money(l.unit * l.qty) + '</span>' +
        (l.regular > l.unit ? '<span class="line__old">' + money(l.regular * l.qty) + '</span>' : '') +
        '<div class="qty"><button data-qty="' + i + '" data-d="-1" aria-label="Quitar uno">−</button><span>' + l.qty + '</span><button data-qty="' + i + '" data-d="1" aria-label="Agregar uno">+</button></div></div></div>';
    }).join('');
    h += smartBox(q);
    if (st.giftThreshold > 0 && st.thresholdGift) {
      const pct = Math.min(100, q.subtotal / st.giftThreshold * 100);
      h += '<div class="boost"><p>' + (q.toThreshold > 0 ? 'Te faltan <b>' + money(q.toThreshold) + '</b> para llevarte <b>' + esc(st.thresholdGift) + '</b> gratis 🎁' : '¡Listo! Ganaste <b>' + esc(st.thresholdGift) + '</b> 🎉') + '</p><div class="progress"><span style="width:' + pct + '%"></span></div></div>';
    }
    if (!q.known) h += '<p class="fine">Ingresa tu celular' + (M.has14() ? ' o DNI' : '') + ': si es tu 1ra compra web tienes −' + st.firstPct + '%, y verás tus premios de ruleta y tarjeta MQG.</p>';
    else if (q.isFirst) h += '<p class="fine" style="color:var(--ok)">¡Bienvenido! Es tu 1ra compra web: −' + st.firstPct + '% aplicado.</p>';
    else h += '<p class="fine">Tienes ' + M.stamps(S.phone) + ' sello' + (M.stamps(S.phone) === 1 ? '' : 's') + ' en tu Tarjeta MQG.</p>';
    if (q.known && q.loyaltyMissing > 0) h += '<p class="fine" style="color:var(--gold)">Agrega ' + money(q.loyaltyMissing) + ' más para usar el descuento de tu Tarjeta MQG.</p>';
    else if (q.toStamp > 0) h += '<p class="fine">Agrega ' + money(q.toStamp) + ' más y esta compra suma un sello.</p>';
    if (q.gifts.length) h += '<div class="gifts"><h4>Tus regalos</h4><ul>' + q.gifts.map((g) => '<li>🎁 ' + esc(g.label) + '<small>' + esc(g.from) + '</small></li>').join('') + '</ul></div>';
    const recos = recommendations();
    if (recos.length) h += '<div class="recos"><h4>Complementa tu compra</h4><div class="recos__row">' + recos.map(recoHTML).join('') + '</div></div>';
    body.innerHTML = h;

    const fee = Number(db().sedes[S.sede].deliveryFee) || 0;
    let f = '<div class="sum">';
    f += '<div><span>Precio regular</span><span>' + money(q.regular) + '</span></div>';
    if (q.promoSavings > 0) f += '<div class="neg"><span>Promociones</span><span>−' + money(q.promoSavings) + '</span></div>';
    q.discounts.forEach((d) => { f += '<div class="neg"><span>' + esc(d.label) + '</span><span>' + (d.note ? esc(d.note) : '−' + money(d.amount)) + '</span></div>'; });
    f += '<div><span>Delivery ' + esc(sedeName(S.sede)) + '</span><span>' + (q.deliveryFee ? money(q.deliveryFee) : (fee && q.baseFee ? 'Gratis (premio)' : 'Gratis')) + '</span></div>';
    f += '<div class="total"><span>Total</span><b>' + money(q.total) + '</b></div></div>';
    if (q.savings > 0) f += '<div class="savings">Estás ahorrando ' + money(q.savings) + (q.gifts.length ? ' + ' + q.gifts.length + ' regalo' + (q.gifts.length > 1 ? 's' : '') : '') + ' 🔥</div>';
    f += '<button class="btn btn--wa btn--block" id="checkoutBtn"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.8-1.1-4.6-4-4.8-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.1.1.7-.1 1.1Z"/></svg> Pedir por WhatsApp</button>';
    foot.innerHTML = f;
  }
  function recoHTML(p) {
    return '<div class="reco"><img loading="lazy" src="' + esc(p.thumb) + '" alt=""><div><b>' + esc(p.name) + '</b><span>' + money(M.unitPrice(p)) + '</span></div><button data-add="' + esc(p.id) + '">+ Agregar</button></div>';
  }
  function openCart() { $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').hidden = false; document.body.style.overflow = 'hidden'; renderCart(); }
  function closeCart() { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').hidden = true; if ($('#modal').hidden) document.body.style.overflow = ''; }

  // ---------- checkout ----------
  function openCheckout() {
    const over = M.quote(S.cart, { sede: S.sede }).lines.find((l) => l.qty > l.stock);
    if (over) { toast('Ajusta las cantidades: ' + over.name + ' tiene ' + over.stock + ' en ' + sedeName(S.sede)); return; }
    const last = ls.get('mqg_last', {}), byDni = M.isDniKey(S.phone);   // en el carrito puso su DNI
    const pays = ['Yape', 'Plin', 'Efectivo', 'Tarjeta', 'Transferencia', 'Contra entrega'];
    openModal('<form class="form" id="coForm" autocomplete="on">' +
      '<h3>Tu pedido</h3><p>Completa tus datos: al confirmar se abre WhatsApp con el detalle de tu pedido listo para enviar.</p>' +
      '<div class="row2"><label>Nombre y apellido<input name="name" required maxlength="60" value="' + esc(last.name || '') + '" autocomplete="name"></label>' +
      '<label>Celular<input name="phone" required inputmode="numeric" maxlength="12" value="' + esc(byDni ? last.phone || '' : S.phone) + '" autocomplete="tel"></label></div>' +
      (M.has05() ? '<label>DNI <small class="muted">· opcional: junta tus sellos de la Tarjeta MQG aunque cambies de celular</small><input name="dni" inputmode="numeric" maxlength="8" value="' + esc(byDni ? S.phone : last.dni || '') + '" placeholder="8 números"></label>' : '') +
      '<fieldset class="seg"><legend>Sede</legend>' + ['moquegua', 'ilo'].map((k) => '<label><input type="radio" name="sede" value="' + k + '"' + (k === S.sede ? ' checked' : '') + '><span>' + esc(sedeName(k)) + '</span></label>').join('') + '</fieldset>' +
      '<fieldset class="seg"><legend>Entrega</legend><label><input type="radio" name="mode" value="delivery" checked><span id="coDeliv">Delivery</span></label><label><input type="radio" name="mode" value="recojo"><span>Recojo en tienda</span></label></fieldset>' +
      '<label id="coAddr">Dirección de entrega<input name="address" maxlength="120" value="' + esc(last.address || '') + '" autocomplete="street-address" placeholder="Calle, número, referencia"></label>' +
      '<fieldset class="seg"><legend>Método de pago</legend>' + pays.map((p, i) => '<label><input type="radio" name="payment" value="' + p + '"' + (i === 0 ? ' checked' : '') + '><span>' + p + '</span></label>').join('') + '</fieldset>' +
      '<label>Notas (opcional)<textarea name="notes" maxlength="200" placeholder="Sabor alternativo, hora de entrega…"></textarea></label>' +
      (ls.get('mqg_prof', false) ? '' : '<details class="opt"><summary>Recibe promos y tu saludo de cumpleaños <small>opcional</small></summary><div class="opt__in">' +
        '<div class="row2"><label>Cumpleaños<span class="bday"><select name="bd" aria-label="Día"><option value="">Día</option>' + Array.from({ length: 31 }, (_, i) => '<option>' + (i + 1) + '</option>').join('') + '</select><select name="bm" aria-label="Mes"><option value="">Mes</option>' + MONTHS.map((m, i) => '<option value="' + (i + 1) + '">' + m + '</option>').join('') + '</select></span></label>' +
        '<label>Tu objetivo<select name="goal"><option value="">Elegir…</option><option value="volumen">Ganar volumen</option><option value="definicion">Definir</option><option value="energia">Más energía</option><option value="salud">Salud</option></select></label></div>' +
        '<label class="check"><input type="checkbox" name="consent"> <span>Acepto que Suplementos MQG guarde estos datos y me escriba por WhatsApp. Puedo pedir que los borren cuando quiera.</span></label></div></details>') +
      '<div class="card" id="coSum" style="padding:16px"></div>' +
      '<p class="form__msg err" id="coMsg" role="alert"></p>' +
      '<button class="btn btn--gold btn--block" type="submit" id="coSubmit">Confirmar y enviar por WhatsApp</button>' +
      '</form>', 'narrow');
    const form = $('#coForm'), asked = {};
    const upd = () => {
      const fd = new FormData(form);
      // trae sus sellos y premios para que el total sea el mismo que se registra
      const ph = M.normPhone(fd.get('phone')), dn = M.validDni(fd.get('dni')) ? M.normDni(fd.get('dni')) : '';
      if (M.validPhone(ph) && !asked[ph + dn] && !M.customerLoaded(ph, dn)) { asked[ph + dn] = 1; M.loadCustomer(ph, dn).then(() => { if (form.isConnected) upd(); }); }
      const sede = fd.get('sede'), mode = fd.get('mode');
      $('#coAddr').hidden = mode !== 'delivery';
      const fee = Number(db().sedes[sede].deliveryFee) || 0;
      $('#coDeliv').textContent = 'Delivery ' + (fee ? money(fee) : 'gratis');
      const q = M.quote(S.cart, { sede, phone: fd.get('phone'), mode, dni: fd.get('dni') || '' });
      $('#coSum').innerHTML = '<div class="sum">' +
        '<div><span>' + q.count + ' producto' + (q.count > 1 ? 's' : '') + '</span><span>' + money(q.subtotal) + '</span></div>' +
        q.discounts.map((d) => '<div class="neg"><span>' + esc(d.label) + '</span><span>' + (d.note ? esc(d.note) : '−' + money(d.amount)) + '</span></div>').join('') +
        '<div><span>' + (mode === 'recojo' ? 'Recojo en tienda' : 'Delivery') + '</span><span>' + (q.deliveryFee ? money(q.deliveryFee) : 'Gratis') + '</span></div>' +
        (q.gifts.length ? '<div><span>Regalos</span><span>' + esc(q.gifts.map((g) => g.label).join(', ')) + '</span></div>' : '') +
        '<div class="total"><span>Total</span><b>' + money(q.total) + '</b></div></div>' +
        (q.savings > 0 ? '<div class="savings" style="margin-bottom:0">Ahorro total: ' + money(q.savings) + '</div>' : '');
    };
    form.addEventListener('input', upd); form.addEventListener('change', upd); upd();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.dataset.busy) return;
      const fd = new FormData(form);
      const info = { name: String(fd.get('name') || ''), phone: String(fd.get('phone') || ''), sede: fd.get('sede'), mode: fd.get('mode'), address: String(fd.get('address') || ''), payment: fd.get('payment'), notes: String(fd.get('notes') || ''), dni: String(fd.get('dni') || '').trim() };
      const msg = $('#coMsg');
      const bd = Number(fd.get('bd')) || 0, bm = Number(fd.get('bm')) || 0;
      if ((bd || bm || fd.get('goal')) && !fd.get('consent')) { msg.textContent = 'Marca la casilla de permiso para guardar tu cumpleaños u objetivo, o déjalos vacíos.'; return; }
      if (!!bd !== !!bm || (bd && bd > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][bm - 1])) { msg.textContent = 'Revisa el día y el mes de tu cumpleaños.'; return; }
      if (fd.get('consent')) info.profile = { consent: true, birthday: bd ? String(bm).padStart(2, '0') + '-' + String(bd).padStart(2, '0') : '', goal: String(fd.get('goal') || '') };
      if (info.name.trim().length < 3) { msg.textContent = 'Escribe tu nombre y apellido.'; return; }
      if (!M.validPhone(info.phone)) { msg.textContent = 'Escribe un celular válido de 9 dígitos (empieza con 9).'; return; }
      if (info.dni && !M.validDni(info.dni)) { msg.textContent = 'El DNI debe tener 8 números, o déjalo vacío.'; return; }
      if (info.mode === 'delivery' && info.address.trim().length < 5) { msg.textContent = 'Escribe tu dirección de entrega.'; return; }
      const over = M.quote(S.cart, { sede: info.sede }).lines.find((l) => l.qty > l.stock);
      if (over) { msg.textContent = over.name + ': solo hay ' + over.stock + ' en ' + sedeName(info.sede) + '.'; return; }
      // la ventana de WhatsApp se abre ya (si no, el navegador la bloquea) y se completa al registrar el pedido
      const waWin = window.open('', '_blank');
      if (waWin) { try { waWin.document.write('<p style="font:16px system-ui;padding:24px">Abriendo WhatsApp…</p>'); } catch (er) {} }
      const btn = $('#coSubmit'); form.dataset.busy = '1'; btn.disabled = true; btn.textContent = 'Registrando pedido…'; msg.textContent = '';
      let order;
      try { order = await M.placeOrder(S.cart, info); }
      catch (er) {
        if (waWin) waWin.close();
        msg.textContent = er.message; delete form.dataset.busy; btn.disabled = false; btn.textContent = 'Confirmar y enviar por WhatsApp';
        return;
      }
      const waUrl = waLink(db().sedes[order.sede].whatsapp, orderText(order));
      if (waWin) waWin.location.href = waUrl;
      S.phone = M.normPhone(info.phone); ls.set('mqg_phone', S.phone); S.phoneDraft = null;
      ls.set('mqg_last', { name: info.name, phone: S.phone, address: info.address, dni: M.validDni(info.dni) ? M.normDni(info.dni) : (ls.get('mqg_last', {}).dni || '') }); ls.set('mqg_order', order.id);
      if (info.profile) ls.set('mqg_prof', true);
      if (info.sede !== S.sede) setSede(info.sede);
      S.cart = []; saveCart(); renderCart(); closeCart(); renderAll();
      showConfirmation(order, !!waWin);
    });
  }

  function orderText(o) {
    const L = [];
    L.push('*Nuevo pedido web · ' + o.id + '*');
    L.push('Cliente: ' + o.customer.name + ' · ' + o.customer.phone);
    L.push('Sede: ' + sedeName(o.sede) + ' · ' + (o.mode === 'recojo' ? 'Recojo en tienda' : 'Delivery a: ' + o.address));
    L.push('Pago: ' + o.payment + (o.customer.dni ? ' · DNI ' + o.customer.dni : ''));
    L.push('');
    o.items.forEach((it) => L.push('• ' + it.qty + ' × ' + it.name + (it.detail ? ' (' + it.detail + ')' : '') + ' — ' + money(it.unit * it.qty)));
    if (o.gifts.length) L.push('🎁 Regalos: ' + o.gifts.join(', '));
    o.discounts.forEach((d) => L.push('➖ ' + d.label + (d.amount ? ': −' + money(d.amount) : '')));
    L.push('Delivery: ' + (o.deliveryFee ? money(o.deliveryFee) : 'gratis'));
    L.push('*Total: ' + money(o.total) + '*' + (o.savings > 0 ? ' (ahorro ' + money(o.savings) + ')' : ''));
    L.push('Compra N° ' + o.purchaseNumber + (o.stamp === false ? '' : ' · suma un sello en la Tarjeta MQG cuando se confirme el pago'));
    if (o.notes) L.push('Notas: ' + o.notes);
    return L.join('\n');
  }

  function showConfirmation(o, opened) {
    const wa = waLink(db().sedes[o.sede].whatsapp, orderText(o));
    openModal('<div class="prize"><div class="ok-badge">✓</div><h3 style="font:900 italic 34px/1 var(--display);text-transform:uppercase;margin:0">¡Pedido registrado!</h3>' +
      '<p style="color:var(--muted)">Tu código de pedido es</p><div class="order-code">' + esc(o.id) + '</div>' +
      '<p style="color:var(--muted)">' + (opened ? 'Se abrió WhatsApp con tu pedido: solo presiona <b style="color:var(--text)">Enviar</b>. ' : 'Envíalo por WhatsApp para confirmarlo. ') + 'Total: <b style="color:var(--text)">' + money(o.total) + '</b>' + (o.savings > 0 ? ' · ahorraste ' + money(o.savings) : '') + '</p>' +
      '<div style="display:grid;gap:10px;margin-top:18px"><a class="btn btn--wa btn--block" target="_blank" rel="noopener" href="' + esc(wa) + '">' + (opened ? 'Abrir WhatsApp otra vez' : 'Enviar pedido por WhatsApp') + '</a>' +
      '</div><p class="fine" style="margin-top:14px">Guarda tu código: cuando confirmemos tu pago' + (o.stamp === false ? '' : ' sumas tu sello y') + ' podrás girar la ruleta.</p></div>', 'narrow');
    $('#spinForm').order.value = o.id; $('#spinForm').phone.value = o.customer.phone;
    burst();
  }

  // ---------- ruleta ----------
  const wheel = { canvas: null, ctx: null };
  function drawWheel() {
    const c = $('#wheel'); if (!c) return;
    const ctx = c.getContext('2d');
    const prizes = db().prizes, pal = X.on() ? X.wheel(prizes.length) : null;
    const n = prizes.length, W = c.width, r = W / 2, rim = 26, ri = r - rim;
    ctx.clearRect(0, 0, W, W);
    const seg = (Math.PI * 2) / n;
    // borde azul con anillo dorado, como la ruleta de la tienda
    ctx.beginPath(); ctx.arc(r, r, r, 0, Math.PI * 2); ctx.fillStyle = '#16244A'; ctx.fill();
    prizes.forEach((z, i) => {
      const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg;
      ctx.beginPath(); ctx.moveTo(r, r); ctx.arc(r, r, ri, a0, a1); ctx.closePath();
      const col = z.color || (pal ? pal[i] : (i % 2 ? '#1B1B1F' : '#FFC21A'));
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.translate(r, r); ctx.rotate(a0 + seg / 2);
      const light = isLight(col);
      ctx.fillStyle = light ? '#111' : '#F5F5F4';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.font = 'italic 800 ' + (n > 10 ? 17 : n > 6 ? 20 : 23) + 'px "Kanit", "Arial Black", sans-serif';
      const words = String(z.label).toUpperCase();
      const icon = z.type === 'none' ? '😭' : z.type === 'retry' ? '🔄' : z.type === 'gift' ? '🎁' : '';
      wrapText(ctx, words, ri - 16, icon ? ri - 16 - ri * .47 : (n > 10 ? 140 : 160));
      if (icon) { ctx.textAlign = 'center'; ctx.font = '26px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.fillText(icon, ri * .37, 0); }
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(r, r, ri, 0, Math.PI * 2); ctx.strokeStyle = '#D9A520'; ctx.lineWidth = 5; ctx.stroke();
    // puntos blancos del borde, uno por espacio
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * seg;
      ctx.beginPath(); ctx.arc(r + Math.cos(a) * (r - rim / 2), r + Math.sin(a) * (r - rim / 2), 6, 0, Math.PI * 2);
      ctx.fillStyle = '#E9ECF5'; ctx.fill();
    }
  }
  function wrapText(ctx, text, x, maxW) {
    const words = text.split(' ');
    const lines = []; let cur = '';
    words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    lines.push(cur);
    const lh = 26; const y0 = -((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => ctx.fillText(l, x, y0 + i * lh));
  }
  function isLight(hex) {
    const h = String(hex).replace('#', ''); if (h.length < 6) return false;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 150;
  }

  function setSpinReady(order) {
    S.spin = order;
    $('#spinBtn').disabled = !order;
    const msg = $('#spinMsg');
    if (order) { msg.className = 'form__msg ok'; msg.textContent = '¡Giro habilitado para el pedido ' + order.id + '! Toca GIRAR.'; }
  }
  async function doSpin() {
    if (!S.spin || S.spinning) return;
    S.spinning = true; $('#spinBtn').disabled = true;
    const msg = $('#spinMsg');
    const res = await M.spin(S.spin.id, S.spinKey);
    if (!res.ok) { S.spinning = false; msg.className = 'form__msg err'; msg.textContent = res.msg; setSpinReady(null); return; }
    const prizes = db().prizes;
    const i = prizes.findIndex((z) => z.id === res.prize.id);
    const seg = 360 / prizes.length;
    const jitter = (Math.random() - .5) * seg * .6;
    const target = 360 - (i + .5) * seg + jitter;
    const base = S.rot - (S.rot % 360);
    S.rot = base + 360 * 6 + target;
    const c = $('#wheel');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    c.style.transition = reduce ? 'none' : 'transform 5.2s cubic-bezier(.12,.75,.1,1)';
    c.style.transform = 'rotate(' + S.rot + 'deg)';
    setTimeout(() => {
      S.spinning = false;
      const z = res.prize;
      if (res.again) {
        $('#spinBtn').disabled = false;
        msg.className = 'form__msg ok'; msg.textContent = '¡Vuelve a intentarlo! Toca GIRAR otra vez.';
        openModal('<div class="prize"><p class="kicker">¡Otra oportunidad!</p><div class="prize__big">' + esc(z.label) + '</div><p style="color:var(--muted)">Este giro no se gasta: toca GIRAR otra vez.</p>' +
          '<div style="margin-top:20px"><button class="btn btn--gold btn--block" data-close>Girar otra vez</button></div></div>', 'narrow');
        return;
      }
      S.spin = null;
      if (z.type === 'none') {
        msg.className = 'form__msg'; msg.textContent = 'Este giro no tuvo premio. Con tu próxima compra giras otra vez.';
        openModal('<div class="prize"><p class="kicker">Esta vez no salió</p><div class="prize__big">' + esc(z.label) + '</div><p style="color:var(--muted)">Con tu próxima compra tienes otro giro.</p>' +
          '<div style="margin-top:20px"><a href="#catalogo" class="btn btn--gold btn--block" data-close>Ver el catálogo</a></div></div>', 'narrow');
        return;
      }
      msg.className = 'form__msg ok'; msg.textContent = 'Premio guardado para tu próxima compra.';
      const how = z.type === 'pct' ? z.value + '% de descuento' : z.type === 'amt' ? money(z.value) + ' de descuento' : z.type === 'ship' ? 'delivery gratis' : z.value + ' de regalo';
      openModal('<div class="prize"><p class="kicker">¡Ganaste!</p><div class="prize__big">' + esc(z.label) + '</div>' +
        '<p style="color:var(--muted)">Tienes <b style="color:var(--text)">' + esc(how) + '</b> en tu siguiente compra con ' + (M.isDniKey(S.spinKey) ? 'tu DNI o ' : '') + 'el celular ' + esc(res.reward.phone) + '. Se aplica solo en el carrito, una única vez.</p>' +
        '<code>' + esc(res.reward.code) + '</code>' +
        '<div style="margin-top:20px"><a href="#tarjeta" class="btn btn--gold btn--block" data-close data-showcard="' + esc(res.reward.phone) + '">Ver mi Tarjeta MQG</a></div></div>', 'narrow');
      burst();
    }, reduce ? 300 : 5300);
  }

  // ---------- tarjeta ----------
  function renderCard(phone) {
    const ph = M.normPhone(phone);
    const known = M.validKey(ph);
    const n = known ? M.stamps(ph) : 0, road = known ? M.openStamps(ph) : 0;
    const inCycle = n % 10;
    const st = db().settings;
    const cycleFull = n > 0 && inCycle === 0;
    const done = cycleFull ? 10 : inCycle;
    let h = '';
    for (let i = 1; i <= 10; i++) {
      const isDone = i <= done;
      const isReward = i === 5 || i === 10;
      const isNext = !isDone && i === done + 1;
      h += '<div class="stamp' + (isDone ? ' stamp--done' : '') + (isReward && !isDone ? ' stamp--reward' : '') + (isNext ? ' stamp--next' : '') + '">' + (isDone ? '✓' : i) +
        (isReward && !isDone ? '<small>−' + (i === 5 ? st.loyalty5 : st.loyalty10) + '%</small>' : '') + '</div>';
    }
    $('#stamps').innerHTML = h;
    $('#cardBar').style.width = (done * 10) + '%';
    const name = known ? (M.ordersOf(ph)[0] ? M.ordersOf(ph)[0].customer.name : '') : '';
    $('#cardOwner').textContent = known ? (name ? name + ' · ' : '') + (M.isDniKey(ph) ? 'DNI ' : '') + ph : 'Ingresa tu celular' + (M.has14() ? ' o DNI' : '') + ' para ver tu progreso';
    let msg;
    const min = M.stampMin() > 0 ? ' desde ' + money(M.stampMin()) : '';
    if (!known) msg = 'Cada compra' + min + ' suma un sello cuando se confirma el pago. ¡La 5ta y la 10ma tienen premio!';
    else if (n === 0 && M.purchases(ph) > 0) msg = 'Aún no tienes sellos. Sumas el primero cuando se confirme el pago de tu compra' + min + '.';
    else if (n === 0) msg = 'Aún no tienes compras. Tu 1ra compra web tiene −' + st.firstPct + '%.';
    else {
      const l = M.loyaltyFor(ph);
      if (l) msg = '🔥 ¡Tu próxima compra es la ' + l.label + '! Tienes −' + l.pct + '% automático' + min + '.';
      else if (M.loyaltyOpen(ph)) msg = 'Tu descuento de tarjeta ya está aplicado en tu pedido pendiente.';
      else { const next = inCycle < 5 ? 5 : 10; const left = next - inCycle; msg = 'Tienes ' + n + ' sello' + (n > 1 ? 's' : '') + '. Tu −' + (next === 5 ? st.loyalty5 : st.loyalty10) + '% llega en tu ' + next + 'ª compra (faltan ' + left + ').'; }
    }
    $('#cardMsg').textContent = msg + (road ? ' ' + road + ' sello' + (road > 1 ? 's se suman' : ' se suma') + ' cuando confirmemos tu pago.' : '');
    const rw = known ? M.rewardsOf(ph) : [];
    $('#cardRewards').innerHTML = rw.slice(0, 4).map((r) => '<div class="reward"><span>⟳ ' + esc(r.prize.label) + ' <code>' + esc(r.code) + '</code></span><b style="color:' + (r.status === 'pendiente' ? 'var(--ok)' : 'var(--dim)') + '">' + (r.status === 'pendiente' ? 'Disponible' : 'Canjeado') + '</b></div>').join('');
  }

  // ---------- confeti ----------
  function burst() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.createElement('canvas'); c.className = 'confetti';
    c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    const ctx = c.getContext('2d');
    const cols = X.on() ? ['#FFC21A', '#D9252E', '#1E8A57', '#FFF6E0', '#FF9F0A'] : X.summer() ? ['#FFC21A', '#FF6B4A', '#13B5AA', '#FFF4DC', '#FF9F0A'] : ['#FFC21A', '#FF9F0A', '#2D6BFF', '#FF4D2E', '#ffffff', '#2BD576'];
    const parts = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2, y: innerHeight * .45, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4,
      s: Math.random() * 7 + 4, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[(Math.random() * cols.length) | 0]
    }));
    let t = 0;
    (function frame() {
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach((p) => { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
      if (++t < 150) requestAnimationFrame(frame); else c.remove();
    })();
  }

  // ---------- reveal ----------
  let io;
  function observeReveal() {
    if (!('IntersectionObserver' in window)) { $$('.reveal').forEach((e) => e.classList.add('in')); return; }
    io = io || new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' });
    $$('.reveal:not(.in)').forEach((e) => io.observe(e));
  }

  // ---------- sede ----------
  function setSede(k) {
    if (!db().sedes[k]) return;
    S.sede = k; ls.set('mqg_sede', k);
    renderAll();
  }

  function renderAll() {
    X.apply(db().settings.theme);
    renderStatic(); renderChips(); renderGrid(); renderCombos(); renderNavfit(); renderPacks(); renderSedes(); renderCart(); drawWheel();
    renderCard(S.phone);
  }

  // ---------- eventos ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a, [data-close]');
    if (!t) { if (e.target.id === 'modal') closeModal(); return; }
    if (t.matches('[data-sede]')) setSede(t.dataset.sede);
    else if (t.matches('[data-setsede]')) { setSede(t.dataset.setsede); toast('Comprando en ' + sedeName(t.dataset.setsede)); }
    else if (t.matches('[data-pick]')) { setSede(t.dataset.pick); ls.set('mqg_sede_ok', 1); closeModal(); toast('Listo: comprando en ' + sedeName(t.dataset.pick)); }
    else if (t.matches('[data-cat]')) { S.cat = t.dataset.cat; renderChips(); renderGrid(); }
    else if (t.matches('[data-view]')) viewProduct(t.dataset.view);
    else if (t.matches('[data-add]')) { addToCart('product', t.dataset.add); if (t.hasAttribute('data-closeafter')) closeModal(); }
    else if (t.matches('[data-addpack]')) { addToCart('pack', t.dataset.addpack); if (t.hasAttribute('data-closeafter')) closeModal(); }
    else if (t.matches('[data-flyer]')) { const pk = M.pack(t.dataset.flyer); if (pk) openModal('<div class="flyer"><img src="' + esc(pk.image) + '" alt="' + esc(pk.name) + '"><div class="flyer__bar"><div><b>' + esc(pk.name) + '</b><span>' + money(pk.price) + '</span></div><button class="btn btn--gold btn--sm" data-addpack="' + esc(pk.id) + '" data-closeafter' + (M.packStock(pk, S.sede) <= 0 ? ' disabled>Agotado' : '>Lo quiero') + '</button></div></div>', 'modal__box--flyer'); }
    else if (t.matches('[data-addcombo]')) { const it = comboFromCard(t.dataset.addcombo); if (it) addToCart('combo', it.id, { burner: it.burner, gift: it.gift }); }
    else if (t.matches('[data-allburner]')) {
      S.burnerAll = S.burnerAll === t.dataset.allburner ? '' : t.dataset.allburner;
      Object.keys(S.combo).forEach((k) => { if (S.burnerAll) S.combo[k].burner = S.burnerAll; });
      ls.set('mqg_combo', S.combo); renderCombos();
      if (S.burnerAll) toast('Mostrando las promos con ' + M.product(S.burnerAll).name);
    }
    else if (t.id === 'combosMore') { S.comboAll = true; renderCombos(); }
    else if (t.matches('[data-nftab]')) { S.nfTab = t.dataset.nftab; S.nfFam = ''; renderNavfit(); }
    else if (t.matches('[data-nffam]')) { S.nfFam = t.dataset.nffam; renderNavfit(); }
    else if (t.matches('[data-nfsheet]')) openModal('<div class="flyer"><img src="' + esc(t.dataset.nfsheet) + '" alt="Flyer de los combos"></div>', 'modal__box--flyer');
    else if (t.matches('[data-qty]')) setQty(Number(t.dataset.qty), Number(t.dataset.d));
    else if (t.id === 'cartBtn') openCart();
    else if (t.id === 'checkoutBtn') openCheckout();
    else if (t.id === 'spinBtn') doSpin();
    if (t.matches('[data-showcard]')) { const f = $('#cardForm'); f.phone.value = t.dataset.showcard; renderCard(t.dataset.showcard); }
    if (t.matches('[data-close]')) { if (!$('#modal').hidden) closeModal(); if ($('#drawer').classList.contains('open') && t.closest('#drawer')) closeCart(); }
  });
  $('#scrim').addEventListener('click', closeCart);
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(); else closeCart(); } });

  let qTimer;
  $('#q').addEventListener('input', (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { S.q = e.target.value; renderGrid(); }, 120); });
  // buscador de la portada
  let hTimer;
  const goSearch = (q) => { S.q = q; S.cat = 'all'; $('#q').value = q; renderChips(); renderGrid(); $('#hres').hidden = true; $('#catalogo').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  $('#hq').addEventListener('input', () => { clearTimeout(hTimer); hTimer = setTimeout(renderHeroSearch, 100); });
  $('#hq').addEventListener('focus', () => {
    // en el celular el teclado tapa la mitad de la pantalla: sube el buscador para que se vean los resultados
    if (innerWidth < 700) scrollTo({ top: scrollY + $('#hsearch').getBoundingClientRect().top - 84, behavior: 'smooth' });
    if ($('#hq').value.trim().length > 1) renderHeroSearch();
  });
  $('#hsearch').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(hTimer); const q = $('#hq').value.trim(); $('#hq').blur(); if (q) goSearch(q); else { $('#hq').focus(); } });
  $('#hsearch').addEventListener('click', (e) => { const b = e.target.closest('[data-hq]'); if (b) { $('#hq').value = b.dataset.hq; goSearch(b.dataset.hq); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('#hsearch')) $('#hres').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#hres').hidden = true; });
  $('#sort').addEventListener('change', (e) => { S.sort = e.target.value; renderGrid(); });

  document.addEventListener('change', (e) => {
    if (e.target.dataset.nfopt) {
      const t = e.target; S.nfOpt[t.dataset.nfopt] = t.value;
      const row = t.closest('.nfx'), base = row && row.dataset.nfrow;
      if (row) {
        const tmp = document.createElement('div'); tmp.innerHTML = nfRow(base, nfPacks('cx').filter((p) => p.items[0] === base));
        const nw = tmp.firstElementChild; nw.classList.add('in'); row.replaceWith(nw);
        const fo = nw.querySelector('[data-nfopt][value="' + CSS.escape(t.value) + '"]'); if (fo) fo.focus();
      }
      return;
    }
    const t = e.target, pid = t.dataset.cburner || t.dataset.cgift;
    if (!pid) return;
    S.combo[pid] = Object.assign({}, S.combo[pid], t.dataset.cburner ? { burner: t.value } : { gift: t.value });
    ls.set('mqg_combo', S.combo);
    const card = t.closest('.combo'), cb = M.comboCfg();
    if (card && cb) {
      const burners = (cb.burners || []).map((b) => Object.assign({ p: M.product(b.id) }, b)).filter((b) => b.p);
      const tmp = document.createElement('div'); tmp.innerHTML = comboCard(M.product(pid), burners, cb.gifts || []);
      const nw = tmp.firstElementChild; nw.classList.add('in'); card.replaceWith(nw);
      const f = nw.querySelector(t.dataset.cburner ? '[data-cburner]' : '[data-cgift][value="' + CSS.escape(t.value) + '"]'); if (f) f.focus();
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'cartPhone') {
      S.phoneDraft = e.target.value; clearTimeout(S.keyT);
      const v = M.normPhone(e.target.value);
      // 8 números pueden ser un DNI o un celular a medio escribir: se espera un momento
      if (M.isDniKey(v) && M.has14()) { S.keyT = setTimeout(() => setKey(v), 900); if (S.phone && S.phone !== v) setKey(''); return; }
      setKey(M.validPhone(v) ? v : '');
    }
  });
  function setKey(next) {
      if (next !== S.phone) {
        S.phone = next; ls.set('mqg_phone', next);
        if (next) M.loadCustomer(next);
        const el = $('#cartPhone'), on = el && document.activeElement === el, pos = el ? el.selectionStart : 0; renderCart();
        const inp = $('#cartPhone'); if (inp && on) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (er) {} }
        renderCard(S.phone);
      }
  }

  $('#spinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const msg = $('#spinMsg');
    msg.className = 'form__msg'; msg.textContent = 'Verificando…';
    if (!M.validKey(f.phone.value)) { msg.className = 'form__msg err'; msg.textContent = 'Escribe tu celular de 9 dígitos' + (M.has14() ? ' o tu DNI de 8.' : '.'); setSpinReady(null); return; }
    const chk = await M.spinCheck(f.order.value, f.phone.value);
    if (!chk.ok) { msg.className = 'form__msg err'; msg.textContent = chk.msg; setSpinReady(null); return; }
    S.spinKey = M.normPhone(f.phone.value);
    setSpinReady(chk.order);
  });

  $('#cardForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.target.phone.value;
    if (!M.validKey(v)) { toast('Escribe un celular de 9 dígitos' + (M.has14() ? ' o un DNI de 8' : '')); return; }
    S.phone = M.normPhone(v); ls.set('mqg_phone', S.phone); S.phoneDraft = null;
    M.loadCustomer(S.phone);
    renderCard(S.phone); renderCart();
  });

  $('#raffleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const msg = $('#raffleMsg');
    if (!M.validPhone(f.phone.value)) { msg.className = 'form__msg err'; msg.textContent = 'Escribe un celular válido de 9 dígitos.'; return; }
    if (f.dataset.busy) return; f.dataset.busy = '1'; msg.className = 'form__msg'; msg.textContent = 'Enviando…';
    const r = await M.raffleJoin({ nombre: f.nombre.value, apellido: f.apellido.value, phone: f.phone.value, sede: f.sede.value });
    msg.className = 'form__msg ' + (r.ok ? 'ok' : 'err');
    msg.textContent = r.ok ? '¡Listo ' + r.entry.nombre + '! Ya estás participando. Mucha suerte 🍀' : r.msg;
    delete f.dataset.busy;
    if (r.ok) { f.reset(); burst(); }
  });

  // al llegar datos nuevos se repinta todo sin perder el cursor del celular del carrito
  M.onChange(() => {
    const a = document.activeElement; const keep = a && a.id === 'cartPhone' ? a.selectionStart : null;
    renderAll();
    if (keep != null) { const inp = $('#cartPhone'); if (inp) { inp.focus(); try { inp.setSelectionRange(keep, keep); } catch (er) {} } }
  });
  M.onError((m) => toast(m));

  // ---------- movimiento: palabra que rota, cuenta regresiva, contadores ----------
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function rotator() {
    const words = X.on() ? ['navidad', 'maceta', 'fiera', 'bestia', 'lúcete'] : X.summer() ? ['verano', 'playa', 'maceta', 'fiera', 'lúcete'] : ['maceta', 'gym rat', 'fiera', 'bestia', 'lúcete'];
    const box = $('#rot'); if (!box || reduceMotion) return;
    let i = 0;
    setInterval(() => {
      i = (i + 1) % words.length;
      const old = box.querySelector('.rot__w');
      const nw = document.createElement('span'); nw.className = 'rot__w rot__w--in'; nw.textContent = words[i];
      old.classList.add('rot__w--out'); box.appendChild(nw);
      setTimeout(() => old.remove(), 600);
    }, 2200);
  })();

  // fotos del hero que se funden una con otra
  (function heroSlides() {
    const imgs = $$('#heroSlides img'); if (imgs.length < 2 || reduceMotion) return;
    let i = 0;
    setInterval(() => { imgs[i].classList.remove('is-on'); i = (i + 1) % imgs.length; imgs[i].classList.add('is-on'); }, 4200);
  })();

  // las promos de la semana vencen el domingo a las 23:59
  function promoEnd() { const d = new Date(); const e = new Date(d); e.setDate(d.getDate() + ((7 - d.getDay()) % 7)); e.setHours(23, 59, 59, 0); return e; }
  (function countdown() {
    const el = $('#countdown'); if (!el) return;
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      const x = X.countdown();       // en Navidad cuenta los días reales para el 25 y el Año Nuevo
      el.parentNode.hidden = !!x && !x.end; if (x && !x.end) return;
      $('.countdown__l').textContent = x ? x.label : 'Terminan en';
      let s = Math.max(0, Math.floor(((x ? x.end : promoEnd()) - new Date()) / 1000));
      const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
      el.innerHTML = '<b>' + d + '</b><small>d</small><b>' + pad(h) + '</b><small>h</small><b>' + pad(m) + '</b><small>m</small><b>' + pad(s) + '</b><small>s</small>';
    };
    tick(); setInterval(tick, 1000);
  })();

  function countUp(el) {
    const target = Number(el.textContent) || 0; if (reduceMotion || target < 3) return;
    const t0 = performance.now();
    (function f(t) { const k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
  }

  // brillo que sigue al mouse en las tarjetas de promo
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest && e.target.closest('.promo, .pcard'); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
    c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
  });

  // ---------- inicio ----------
  if (!db().sedes[S.sede]) S.sede = 'moquegua';
  const qSede = new URLSearchParams(location.search).get('sede');
  if (qSede && db().sedes[qSede]) { S.sede = qSede; ls.set('mqg_sede', qSede); ls.set('mqg_sede_ok', 1); }
  if (S.phone) { $('#cardForm').phone.value = S.phone; $('#spinForm').phone.value = S.phone; $('#spinForm').order.value = ls.get('mqg_order', ''); }
  renderAll();
  if (!ls.get('mqg_sede_ok', 0) && !S.cart.length) askSede();
  if (S.phone) M.loadCustomer(S.phone);
  if (M.online) M.ready.then(() => { if (M.status() === 'error') toast('Sin conexión: mostrando el catálogo guardado'); });
  $$('[data-count]').forEach(countUp);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawWheel);
})();
