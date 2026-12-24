/* Suplementos MQG — catálogo para compartir (PDF A4).
   catalogo.html?tipo=promos | productos | todo   y   &sede=moquegua | ilo (solo cambia los datos de contacto)
   Lee los mismos precios que la tienda: si cambias algo en el panel, el catálogo sale actualizado. */
(function () {
  const M = window.MQG, D = window.MQG_DEFAULTS || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'S/ ' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
  const money2 = (n) => 'S/ ' + (Math.round(n * 100) / 100).toFixed(2);
  const q = new URLSearchParams(location.search);
  const tipo = ['promos', 'productos', 'todo'].includes(q.get('tipo')) ? q.get('tipo') : 'todo';
  const sedeQ = ['moquegua', 'ilo'].includes(q.get('sede')) ? q.get('sede') : '';
  document.querySelectorAll('#tools [data-t]').forEach((a) => { a.classList.toggle('on', a.dataset.t === tipo); if (sedeQ) a.href += '&sede=' + sedeQ; });
  const sel = document.getElementById('sedeSel');
  if (sel) { sel.value = sedeQ; sel.onchange = () => { const u = new URLSearchParams(location.search); if (sel.value) u.set('sede', sel.value); else u.delete('sede'); location.search = u.toString(); }; }

  // la dirección web solo se imprime con dominio propio (no la de github.io)
  const web = /github\.io|localhost|127\.0\.0\.1/.test(location.hostname) ? '' : (location.host + location.pathname.replace(/catalogo\.html$/, '')).replace(/\/$/, '');
  const date = new Date().toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
  const phone = (w) => { const d = String(w || '').replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, ''); return d.length === 9 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d; };
  // oculta los textos de relleno de antes (dirección por confirmar, horario de ejemplo)
  const PLACEHOLDER = /por confirmar|Lun a Sáb 9:00 a\.m\. – 9:00 p\.m\. · Dom 10:00/i;
  const real = (k, f) => { const v = (M.db.sedes[k] || {})[f]; return v && !PLACEHOLDER.test(v) ? v : ''; };

  function sedes() {
    const keys = sedeQ ? [sedeQ] : ['moquegua', 'ilo'];
    return keys.filter((k) => M.db.sedes[k]).map((k) => {
      const s = M.db.sedes[k], fee = Number(s.deliveryFee) || 0;
      return { k, name: s.name, wa: phone(s.whatsapp), fee: fee ? 'Delivery en ' + s.name + ' por ' + money(fee) : 'Delivery GRATIS en ' + s.name, address: real(k, 'address'), hours: real(k, 'hours'), ig: ((M.igOf ? M.igOf(k) : '') || '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?#].*$/, '') };
    });
  }
  function contact(cls) {
    const list = sedes(), sameWa = list.length > 1 && list.every((s) => s.wa === list[0].wa);
    return '<div class="ct ' + (cls || '') + '">' + list.map((s) => '<div class="ct__s"><small>Sede</small><b>' + esc(s.name) + '</b>' +
      (sameWa ? '' : '<span class="ct__wa">WhatsApp ' + esc(s.wa) + '</span>') + '<span>' + esc(s.fee) + '</span>' +
      (s.address ? '<span>' + esc(s.address) + '</span>' : '') + (s.hours ? '<span>Horario: ' + esc(s.hours) + '</span>' : '') + (s.ig ? '<span>Instagram @' + esc(s.ig) + '</span>' : '') + '</div>').join('') +
      (sameWa ? '<div class="ct__s ct__one"><small>Pedidos</small><b>WhatsApp</b><span class="ct__wa">' + esc(list[0].wa) + '</span></div>' : '') + '</div>';
  }
  const band = (k, t, sub) => '<header class="band"><img src="img/logo.jpg" alt=""><div><small>' + esc(k) + '</small><h2>' + t + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><i class="band__sun" aria-hidden="true"></i></header>';

  // ---------- datos ----------
  let cb = null;   // se lee al dibujar (en línea, después de cargar los datos)
  const prots = () => (cb && cb.active !== false ? (cb.proteins || []).map(M.product).filter((p) => p && p.active) : []);
  const burners = () => (cb ? (cb.burners || []).map((b) => Object.assign({}, b, { p: M.product(b.id) })).filter((b) => b.p && b.p.active) : []);
  const packs = () => M.db.packs.filter((pk) => M.packLive(pk) && !pk.group);
  // flyers de los combos de Verano Fitness (packs con group), sin repetir y en orden
  const sheets = () => M.db.packs.filter((pk) => M.packLive(pk) && pk.group && pk.sheet).map((pk) => pk.sheet).filter((s, i, a) => a.indexOf(s) === i).sort();

  // ---------- portada ----------
  function cover() {
    const T = { promos: ['Promos', 'de verano', 'Proteína + quemador con regalo y packs listos para entrenar.'], productos: ['Productos', 'por unidad', 'Proteínas, creatinas, ganadores, preentrenos, quemadores y más. Originales.'], todo: ['Catálogo', 'de verano', 'Todas nuestras promos y todos nuestros productos en un solo lugar.'] }[tipo];
    const pics = (tipo === 'productos' ? M.db.products.filter((p) => p.active) : prots()).filter((p) => p.thumb);
    const pick = [0, 3, 7, 1, 5].map((i) => pics[i % Math.max(1, pics.length)]).filter(Boolean);
    const pct = Number(M.db.settings.firstPct) || 0;
    const perks = ['Delivery a domicilio', 'Pago contra entrega', 'Tarjeta MQG: 5ta compra −' + (M.db.settings.loyalty5 || 10) + '%', '1 giro en la ruleta por compra', pct ? '−' + pct + '% en tu 1ra compra web' : '', 'Productos 100% originales'].filter(Boolean);
    return '<section class="pg cover"><i class="cv__sun" aria-hidden="true"></i><i class="cv__waves" aria-hidden="true"></i>' +
      '<div class="cv__top"><img src="img/logo.jpg" alt=""><div><b>Suplementos MQG</b><span>Moquegua · Ilo</span></div><em>Verano ' + new Date(Date.now() + 20 * 864e5).getFullYear() + '</em></div>' +
      '<div class="cv__title"><h1>' + T[0] + '<span>' + T[1] + '</span></h1><p>' + esc(T[2]) + '</p></div>' +
      '<div class="cv__pics">' + pick.map((p, i) => '<img class="cv__pic cv__pic--' + i + '" src="' + esc(p.img || p.thumb) + '" alt="">').join('') + '</div>' +
      '<ul class="cv__perks">' + perks.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>' +
      contact('ct--cover') +
      '<div class="cv__foot"><span>' + (web ? 'Pide por la web: <b>' + esc(web) + '</b>' : 'Pide por nuestra web o por WhatsApp') + '</span><span>Precios al ' + esc(date) + ' · Sujetos a stock de cada sede</span></div></section>';
  }

  // ---------- promos ----------
  function promosHtml() {
    let html = '';
    const P = prots(), B = burners(), gifts = cb ? cb.gifts || [] : [];
    if (P.length && B.length) {
      const offs = Array.from(new Set(B.map((b) => Number(b.off) || 0))).sort((a, b) => b - a);
      html += '<section class="pg">' + band('Promo de verano', 'Proteína <span>+ quemador</span>', 'Elige tu proteína, escoge tu quemador y llévate de regalo <b>' + esc(gifts.join(', ').replace(/, ([^,]*)$/, ' o $1')) + '</b>. Te descontamos <b>' + money(offs[0]) + '</b>' + (offs.length > 1 ? ' (' + offs.slice(1).map((o) => money(o) + ' con ' + esc(B.filter((b) => Number(b.off) === o).map((b) => b.p.name).join(', '))).join('; ') + ')' : '') + '.') +
        '<ol class="steps"><li><b>1</b>Elige tu proteína</li><li><b>2</b>Elige tu quemador</li><li><b>3</b>Escoge tu regalo</li></ol>' +
        '<p class="fine fine--top">Precio final de la proteína + el quemador juntos, con 1 regalo a escoger. Quemadores americanos marcados con <em class="usa">USA</em>.</p>' +
        '<div class="combos">' + P.map((p) => {
          const rows = B.map((b) => { const k = M.comboOf({ id: p.id, burner: b.id, gift: gifts[0] }); return k ? '<li><img src="' + esc(b.p.thumb) + '" alt=""><span>' + esc(b.p.name) + (b.us ? ' <em>USA</em>' : '') + '</span><b>' + money2(k.price) + '</b></li>' : ''; }).join('');
          return '<article class="combo"><div class="combo__hd"><img src="' + esc(p.img || p.thumb) + '" alt=""><div><small>' + esc(p.brand) + '</small><h3>' + esc(p.name) + '</h3><span>' + esc(p.detail) + '</span><em>Sola ' + money(M.unitPrice(p)) + '</em></div></div><p class="combo__plus">+ tu quemador</p><ul>' + rows + '</ul></article>';
        }).join('') + '</div></section>';
    }
    const K = packs();
    const F = K.filter((pk) => pk.image), addon = M.db.settings.packAddon;
    if (F.length) {
      // promos con flyer: el flyer ya trae todo (productos, precio y regalo)
      const g = F.every((pk) => pk.gift && pk.gift === F[0].gift) ? F[0].gift : '';
      // 4 por hoja, con el flyer en alta calidad (img/promos/hd) si existe
      const hd = (s) => String(s).replace(/^img\/promos\/(d\d+\.jpg)$/, 'img/promos/hd/$1');
      const card = (pk, n) => { const reg = M.packShown(pk); return '<figure class="fl"><img src="' + esc(hd(pk.image)) + '" alt=""><figcaption><i>' + n + '</i><span>' + esc(pk.name) + '<small>' + esc(pk.tagline || '') + '</small></span><b>' + (reg > pk.price ? '<s>' + money(reg) + '</s>' : '') + money(pk.price) + '</b></figcaption></figure>'; };
      for (let i = 0; i < F.length; i += 4) {
        html += '<section class="pg pg--fl">' + (i ? '<div class="fl-hd"><b>Catálogo exclusivo · ' + F.length + ' promociones</b><span>' + (i / 4 + 1) + ' / ' + Math.ceil(F.length / 4) + '</span></div>'
          : band('Catálogo exclusivo', F.length + ' <span>promociones</span>', 'Packs armados con precio especial.' + (g ? ' Todos traen de regalo: <b>' + esc(g) + '</b>.' : '')) + (addon ? '<p class="fl-note">＋ ' + esc(addon) + '</p>' : '')) +
          '<div class="flyers">' + F.slice(i, i + 4).map((pk, k) => card(pk, i + k + 1)).join('') + '</div></section>';
      }
    }
    const SH = sheets();
    if (SH.length) {
      html += SH.map((s, i) => '<section class="pg pg--nf">' + (i ? '<div class="fl-hd"><b>Verano Fitness · combos + creatina</b><span>' + (i + 1) + ' / ' + SH.length + '</span></div>'
        : band('Verano Fitness', 'Combos <span>+ creatina</span>', 'Combo 1 y Combo 2 de cada proteína, y combos con 3 regalos. Pídelos por la web o por WhatsApp.')) +
        '<img class="nf-sheet" src="' + esc(s) + '" alt=""></section>').join('');
    }
    const K2 = K.filter((pk) => !pk.image);
    if (K2.length) {
      html += '<section class="pg">' + band('Todo el año', 'Packs <span>MQG</span>', 'Combos armados con regalo incluido.') + '<div class="packs">' + K2.map((pk) => {
        const items = pk.items.map(M.product).filter(Boolean), reg = M.packShown(pk);
        return '<article class="pack pack--' + esc(pk.theme || 'gold') + '"><div class="pack__im">' + items.slice(0, 3).map((p) => '<img src="' + esc(p.thumb) + '" alt="">').join('') + '</div>' +
          '<div class="pack__tx">' + (pk.badge ? '<small>' + esc(pk.badge) + '</small>' : '') + '<h3>' + esc(pk.name) + '</h3>' + (pk.tagline ? '<p>' + esc(pk.tagline) + '</p>' : '') +
          '<ul>' + items.map((p) => '<li>' + esc(p.name) + ' <span>· ' + esc(p.detail) + '</span></li>').join('') + (pk.extras || []).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
          (pk.gift ? '<span class="gift">🎁 Regalo: ' + esc(pk.gift) + '</span>' : '') +
          '<div class="pack__pr">' + (reg > pk.price ? '<s>' + money(reg) + '</s>' : '') + '<b>' + money(pk.price) + '</b>' + (reg > pk.price ? '<em>Ahorras ' + money(reg - pk.price) + '</em>' : '') + '</div></div></article>';
      }).join('') + '</div></section>';
    }
    return html;
  }

  // ---------- productos ----------
  function productosHtml() {
    const pct = Number(M.db.settings.firstPct) || 0;
    const groups = M.CATS.map((c) => ({ c, list: M.db.products.filter((p) => p.active && p.cat === c.id) })).filter((g) => g.list.length);
    return groups.map((g, i) => '<section class="pg' + (i ? ' pg--flow' : '') + '">' + (i ? '' : band('Productos por unidad', 'Todo <span>MQG</span>', 'Precio por unidad.' + (pct ? ' En tu primera compra por la web tienes <b>−' + pct + '%</b> extra.' : ''))) +
      '<h2 class="cat">' + esc(g.c.name) + '<small>' + g.list.length + ' productos</small></h2><div class="grid">' + g.list.map((p) => {
        const u = M.unitPrice(p);
        return '<article class="pc"><div class="pc__im"><img src="' + esc(p.img || p.thumb) + '" alt="">' + (u < p.price ? '<span class="pc__off">−' + Math.round((1 - u / p.price) * 100) + '%</span>' : '') + '</div>' +
          '<small>' + esc(p.brand) + '</small><h3>' + esc(p.name) + '</h3><span class="pc__d">' + esc(p.detail) + '</span>' + (p.gift ? '<span class="gift">🎁 ' + esc(p.gift) + '</span>' : '') +
          '<div class="pc__pr">' + (u < p.price ? '<s>' + money(p.price) + '</s>' : '') + '<b>' + money(u) + '</b></div>' +
          (pct ? '<span class="pc__web">Web 1ra compra: ' + money2(Math.round(u * (100 - pct)) / 100) + '</span>' : '') + '</article>';
      }).join('') + '</div></section>').join('');
  }

  function close() {
    return '<section class="pg pg--flow end"><div class="end__box"><img src="img/logo.jpg" alt=""><div><h2>¿Cómo pedir?</h2><ol><li>' + (web ? 'Entra a <b>' + esc(web) + '</b>' : 'Entra a nuestra <b>página web</b>') + ' o escríbenos por WhatsApp.</li><li>Elige tu sede, arma tu carrito y envía tu pedido.</li><li>Paga como quieras: Yape, Plin, efectivo, tarjeta o contra entrega.</li></ol>' +
      '<p>Cada compra pagada suma un sello en tu <b>Tarjeta MQG</b> y te da <b>1 giro en la ruleta</b>.</p></div></div>' + contact('ct--end') + '</section>';
  }

  function render() {
    cb = M.comboCfg ? M.comboCfg() : null;
    document.title = { promos: 'Promos de verano', productos: 'Productos por unidad', todo: 'Catálogo de verano' }[tipo] + ' · Suplementos MQG';
    document.getElementById('cat').innerHTML = cover() + (tipo !== 'productos' ? promosHtml() : '') + (tipo !== 'promos' ? productosHtml() : '') + close();
    const imgs = [...document.images].filter((i) => !i.complete);
    Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))).then(() => { document.body.dataset.ready = '1'; });
  }
  Promise.resolve(M.online ? M.ready : null).then(render, render);
})();
