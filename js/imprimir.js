/* Suplementos MQG — listas de precios para imprimir o guardar como PDF */
(function () {
  const M = window.MQG;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'S/ ' + (Math.round(n * 100) / 100).toFixed(2);
  const tipo = new URLSearchParams(location.search).get('tipo') === 'promos' ? 'promos' : 'productos';
  document.querySelectorAll('#tools [data-t]').forEach((a) => a.classList.toggle('on', a.dataset.t === tipo));

  function head(title, sub) {
    const d = M.db, s = d.sedes, fee = (k) => (s[k] ? Number(s[k].deliveryFee) || 0 : 0);
    const wa = (s.moquegua && s.moquegua.whatsapp) || '51916927604';
    const date = new Date().toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
    return '<header class="hd"><img src="img/logo.jpg" alt=""><div><h1>' + title + '</h1><p>' + sub + '</p></div>' +
      '<div class="hd__r"><b>Suplementos MQG</b><span>WhatsApp +' + esc(wa.slice(0, 2)) + ' ' + esc(wa.slice(2, 5)) + ' ' + esc(wa.slice(5, 8)) + ' ' + esc(wa.slice(8)) + '</span>' +
      '<span>Delivery Moquegua ' + (fee('moquegua') ? money(fee('moquegua')) : 'gratis') + ' · Ilo ' + (fee('ilo') ? money(fee('ilo')) : 'gratis') + '</span><span>Precios al ' + esc(date) + '</span></div></header>';
  }
  const web = /github\.io|localhost|127\.0\.0\.1/.test(location.hostname) ? '' : (location.host + location.pathname.replace(/imprimir\.html$/, '')).replace(/\/$/, '');
  const foot = () => '<footer class="ft">' + (web ? 'Pide en <b>' + esc(web) + '</b>' : 'Pide por nuestra web o por WhatsApp') + ' · Cada compra pagada suma un sello en tu Tarjeta MQG y un giro en la ruleta. Precios sujetos a stock de cada sede.</footer>';

  function productos() {
    const pct = Number(M.db.settings.firstPct) || 0;
    const groups = M.CATS.map((c) => ({ c, list: M.db.products.filter((p) => p.active && p.cat === c.id) })).filter((g) => g.list.length);
    return head('Productos por unidad', 'Precio regular' + (pct ? ' y precio con −' + pct + '% en tu 1ra compra por la web' : '')) +
      groups.map((g) => '<section class="cat"><h2>' + esc(g.c.name) + '</h2><table><thead><tr><th></th><th>Producto</th><th>Presentación</th><th class="n">Precio</th>' + (pct ? '<th class="n">1ra compra web −' + pct + '%</th>' : '') + '</tr></thead><tbody>' +
        g.list.map((p) => { const u = M.unitPrice(p); return '<tr><td class="im"><img src="' + esc(p.thumb) + '" alt=""></td><td><b>' + esc(p.name) + '</b><small>' + esc(p.brand) + '</small></td><td>' + esc(p.detail) + (p.gift ? '<small class="gift">🎁 ' + esc(p.gift) + '</small>' : '') + '</td>' +
          '<td class="n">' + (u < p.price ? '<s>' + money(p.price) + '</s> ' : '') + '<b>' + money(u) + '</b></td>' + (pct ? '<td class="n hi">' + money(Math.round(u * (100 - pct)) / 100) + '</td>' : '') + '</tr>'; }).join('') +
        '</tbody></table></section>').join('') + foot();
  }

  function promos() {
    const cb = M.comboCfg ? M.comboCfg() : null;
    const prots = cb ? (cb.proteins || []).map(M.product).filter((p) => p && p.active) : [];
    const burners = cb ? (cb.burners || []).map((b) => Object.assign({}, b, { p: M.product(b.id) })).filter((b) => b.p && b.p.active) : [];
    const gifts = cb ? cb.gifts || [] : [], gift = gifts.join(', ');
    let html = head('Promociones', 'Promos de verano: proteína + quemador, y packs que van todo el año');
    if (prots.length && burners.length) {
      const offs = Array.from(new Set(burners.map((b) => Number(b.off) || 0))).sort((a, b) => b - a);
      html += '<section class="cat"><h2>Proteína + quemador <em>· promo de verano</em></h2>' +
        '<p class="how">1) Elige tu proteína. 2) Elige tu quemador. 3) Escoge tu regalo: <b>' + esc(gift) + '</b>. Descuento de ' + offs.map(money).join(' o ') + ' sobre el precio de los dos por separado' + (cb.round === '9.90' && M.has06() ? ', con precio final terminado en 9.90' : '') + '.</p>' +
        '<table class="mx"><thead><tr><th colspan="2">Proteína</th>' + burners.map((b) => '<th class="n"><img src="' + esc(b.p.thumb) + '" alt=""><b>' + esc(b.p.name) + '</b><small>' + money(b.p.price) + (b.us ? ' · americano' : '') + '</small></th>').join('') + '</tr></thead><tbody>' +
        prots.map((p) => '<tr><td class="im"><img src="' + esc(p.thumb) + '" alt=""></td><td><b>' + esc(p.name) + '</b><small>' + esc(p.detail) + ' · ' + money(p.price) + '</small></td>' +
          burners.map((b) => { const k = M.comboOf({ id: p.id, burner: b.id, gift: gifts[0] }); return '<td class="n">' + (k ? '<b>' + money(k.price) + '</b><small>antes ' + money(k.regular) + '</small>' : '—') + '</td>'; }).join('') + '</tr>').join('') +
        '</tbody></table><p class="fine">Todas incluyen 1 regalo a escoger: ' + esc(gift) + '.</p></section>';
    } else {
      html += '<p class="fine">Las promos de proteína + quemador no están activas.</p>';
    }
    const nf = M.db.packs.filter((pk) => M.packLive(pk) && pk.group);
    const cx = nf.filter((pk) => pk.group === 'cx'), cg = nf.filter((pk) => pk.group === 'cg');
    const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
    if (cx.length) {
      const bases = uniq(cx.map((pk) => pk.items[0]));
      const cell = (b, t) => { const o = cx.filter((pk) => pk.items[0] === b && Number(pk.tier) === t); if (!o.length) return '<td class="n">—</td>';
        const prs = uniq(o.map((pk) => pk.price)), reg = M.packShown(o[0]);
        return '<td class="n nf"><b>' + prs.map(money).join(' / ') + '</b><small>antes ' + money(reg) + '</small><small class="nf__c">' + esc(o.map((pk) => String(pk.name).split(' + creatina ')[1] || '').join(' o ')) + '</small></td>'; };
      html += '<section class="cat"><h2>Combos + creatina <em>· Verano Fitness</em></h2><p class="how">Combo 1: creatina Ultimate 120 g o Universe 150 g. Combo 2: creatina Supreme 250 g o Level Pro 250 g. Todos con shaker de regalo.</p>' +
        '<table><thead><tr><th></th><th>Proteína</th><th class="n">Sola</th><th class="n">Combo 1</th><th class="n">Combo 2</th></tr></thead><tbody>' +
        bases.map((b) => { const p = M.product(b); if (!p) return ''; const f = cx.find((pk) => pk.items[0] === b);
          return '<tr><td class="im"><img src="' + esc(p.thumb) + '" alt=""></td><td><b>' + esc(f.fam + ' ' + (f.size || '')) + '</b><small>' + esc(p.detail) + '</small></td><td class="n">' + money(M.unitPrice(p)) + '</td>' + cell(b, 1) + cell(b, 2) + '</tr>'; }).join('') +
        '</tbody></table></section>';
    }
    if (cg.length) {
      const fams = uniq(cg.map((pk) => pk.fam)), creas = uniq(cg.map((pk) => pk.items[1]));
      html += '<section class="cat"><h2>Combos con 3 regalos <em>· Verano Fitness</em></h2><p class="how">Proteína + creatina. Regalo: <b>' + esc(cg[0].gift || '') + '</b>.</p>' +
        '<table class="mx"><thead><tr><th colspan="2">Creatina</th>' + fams.map((f) => '<th class="n"><b>' + esc(f) + '</b></th>').join('') + '</tr></thead><tbody>' +
        creas.map((c) => { const p = M.product(c); if (!p) return ''; const lbl = String((cg.find((pk) => pk.items[1] === c) || {}).name || '').split(' + ').slice(1).join(' + ');
          return '<tr><td class="im"><img src="' + esc(p.thumb) + '" alt=""></td><td><b>' + esc(lbl || p.name) + '</b><small>' + esc(p.detail) + '</small></td>' +
            fams.map((f) => { const pk = cg.find((x) => x.fam === f && x.items[1] === c); return '<td class="n">' + (pk ? '<b>' + money(pk.price) + '</b>' : '—') + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table></section>';
    }
    const packs = M.db.packs.filter((pk) => M.packLive(pk) && !pk.group);
    if (packs.length) html += '<section class="cat"><h2>Packs <em>· todo el año</em></h2><div class="packs">' + packs.map((pk) => {
      const items = pk.items.map(M.product).filter(Boolean), reg = M.packShown(pk);
      return '<article><div class="pk__im">' + items.slice(0, 3).map((p) => '<img src="' + esc(p.thumb) + '" alt="">').join('') + '</div><div><h3>' + esc(pk.name) + '</h3><ul>' + items.map((p) => '<li>' + esc(p.name + ' · ' + p.detail) + '</li>').join('') + '</ul>' +
        (pk.gift ? '<small class="gift">🎁 Regalo: ' + esc(pk.gift) + '</small>' : '') + '<p class="pr">' + (reg > pk.price ? '<s>' + money(reg) + '</s> ' : '') + '<b>' + money(pk.price) + '</b></p></div></article>';
    }).join('') + '</div></section>';
    return html + foot();
  }

  function render() {
    document.title = (tipo === 'promos' ? 'Promociones' : 'Productos por unidad') + ' · Suplementos MQG';
    document.getElementById('doc').innerHTML = tipo === 'promos' ? promos() : productos();
    document.body.dataset.ready = '1';
  }
  Promise.resolve(M.online ? M.ready : null).then(render, render);
})();
