/* Suplementos MQG — capa de datos y reglas del negocio.
   Hoy guarda todo en el navegador (localStorage). Para operar con varias
   personas a la vez, reemplaza load()/save() por una base de datos en línea
   (Supabase, Firebase, etc.); el resto del sitio no necesita cambiar. */
(function () {
  const KEY = 'mqg_db_v1';
  const D = window.MQG_DEFAULTS;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function fresh() {
    return {
      version: 1,
      products: clone(D.products),
      packs: clone(D.packs),
      sedes: clone(D.sedes),
      prizes: clone(D.prizes),
      settings: clone(D.settings),
      orders: [],
      rewards: [],
      raffle: [],
      winners: []
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const db = JSON.parse(raw);
      const base = fresh();
      for (const k of Object.keys(base)) if (db[k] === undefined) db[k] = base[k];
      db.settings = Object.assign({}, base.settings, db.settings);
      return db;
    } catch (e) { return fresh(); }
  }

  let db = load();
  const listeners = [];
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { alert('No se pudo guardar: el almacenamiento del navegador está lleno. Usa imágenes más livianas o enlaces a imágenes.'); }
    listeners.forEach((fn) => fn(db));
  }
  window.addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); listeners.forEach((fn) => fn(db)); } });

  // ---------- utilidades ----------
  const money = (n) => 'S/ ' + (Math.round(n * 100) / 100).toFixed(Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2);
  const normPhone = (s) => { let d = String(s || '').replace(/\D/g, ''); if (d.length === 11 && d.startsWith('51')) d = d.slice(2); return d; };
  const validPhone = (s) => /^9\d{8}$/.test(normPhone(s));
  const uid = (p) => p + Math.random().toString(36).slice(2, 7).toUpperCase() + Date.now().toString(36).slice(-3).toUpperCase();

  const product = (id) => db.products.find((p) => p.id === id);
  const pack = (id) => db.packs.find((p) => p.id === id);
  const unitPrice = (p) => (p.promo && p.promo < p.price ? p.promo : p.price);
  const firstPrice = (p) => unitPrice(p) * (1 - db.settings.firstPct / 100);
  const packRegular = (pk) => pk.items.reduce((s, id) => s + (product(id) ? product(id).price : 0), 0);
  const stockOf = (p, sede) => (p.stock && p.stock[sede]) || 0;
  const packStock = (pk, sede) => Math.min(...pk.items.map((id) => (product(id) ? stockOf(product(id), sede) : 0)));

  // ---------- clientes y fidelización ----------
  function ordersOf(phone) {
    const ph = normPhone(phone);
    return db.orders.filter((o) => o.customer.phone === ph && o.status !== 'cancelado');
  }
  function purchases(phone) { return ordersOf(phone).length; }
  // descuento para la PRÓXIMA compra según la tarjeta (ciclo de 10 sellos)
  function loyaltyFor(phone) {
    const n = purchases(phone) + 1;
    const pos = ((n - 1) % 10) + 1;
    if (pos === 5) return { pct: db.settings.loyalty5, label: '5ª compra' };
    if (pos === 10) return { pct: db.settings.loyalty10, label: '10ª compra' };
    return null;
  }
  function pendingRewards(phone) {
    const ph = normPhone(phone);
    return db.rewards.filter((r) => r.phone === ph && r.status === 'pendiente');
  }
  function customers() {
    const map = {};
    db.orders.forEach((o) => {
      const k = o.customer.phone;
      if (!map[k]) map[k] = { phone: k, name: o.customer.name, orders: 0, spent: 0, last: o.date, sede: o.sede };
      if (o.status !== 'cancelado') { map[k].orders++; map[k].spent += o.total; }
      if (o.date > map[k].last) { map[k].last = o.date; map[k].name = o.customer.name; map[k].sede = o.sede; }
    });
    return Object.values(map).sort((a, b) => b.last.localeCompare(a.last));
  }

  // ---------- cálculo del carrito ----------
  // cart: [{kind:'product'|'pack', id, qty}]
  function quote(cart, opts) {
    opts = opts || {};
    const sede = opts.sede || 'moquegua';
    const phone = normPhone(opts.phone);
    const known = validPhone(phone);
    const lines = [];
    let regular = 0, subtotal = 0;
    const gifts = [];
    cart.forEach((c) => {
      if (c.kind === 'pack') {
        const pk = pack(c.id); if (!pk) return;
        const reg = packRegular(pk);
        lines.push({ ...c, name: pk.name, unit: pk.price, regular: reg, img: product(pk.items[0]) ? product(pk.items[0]).thumb : '', stock: packStock(pk, sede) });
        regular += reg * c.qty; subtotal += pk.price * c.qty;
        if (pk.gift) gifts.push({ label: pk.gift + (c.qty > 1 ? ' ×' + c.qty : ''), from: pk.name });
      } else {
        const p = product(c.id); if (!p) return;
        const u = unitPrice(p);
        lines.push({ ...c, name: p.name, detail: p.detail, unit: u, regular: p.price, img: p.thumb, stock: stockOf(p, sede) });
        regular += p.price * c.qty; subtotal += u * c.qty;
        if (p.gift) gifts.push({ label: p.gift + (c.qty > 1 ? ' ×' + c.qty : ''), from: p.name });
      }
    });

    const discounts = [];
    const isFirst = known && purchases(phone) === 0;
    let pctOff = 0;
    if (isFirst && db.settings.firstPct > 0) {
      pctOff = db.settings.firstPct;
      discounts.push({ label: '1ra compra web −' + db.settings.firstPct + '%', amount: subtotal * db.settings.firstPct / 100 });
    } else if (known) {
      const l = loyaltyFor(phone);
      if (l) { pctOff = l.pct; discounts.push({ label: 'Tarjeta MQG · ' + l.label + ' −' + l.pct + '%', amount: subtotal * l.pct / 100 }); }
    }

    let reward = null, freeShip = false;
    if (known && subtotal > 0) {
      reward = pendingRewards(phone)[0] || null;
      if (reward) {
        const z = reward.prize;
        if (z.type === 'pct') discounts.push({ label: 'Premio ruleta −' + z.value + '%', amount: subtotal * z.value / 100 });
        else if (z.type === 'amt') discounts.push({ label: 'Premio ruleta −' + money(z.value), amount: Math.min(z.value, subtotal) });
        else if (z.type === 'gift') gifts.push({ label: z.value, from: 'Premio ruleta' });
        else if (z.type === 'ship') freeShip = true;
      }
    }

    const thresholdGift = db.settings.giftThreshold > 0 && subtotal >= db.settings.giftThreshold;
    if (thresholdGift && db.settings.thresholdGift) gifts.push({ label: db.settings.thresholdGift, from: 'Compra mayor a ' + money(db.settings.giftThreshold) });
    const toThreshold = db.settings.giftThreshold > 0 ? Math.max(0, db.settings.giftThreshold - subtotal) : 0;

    const disc = Math.min(subtotal, discounts.reduce((s, d) => s + d.amount, 0));
    const baseFee = opts.mode === 'recojo' ? 0 : (db.sedes[sede] ? Number(db.sedes[sede].deliveryFee) || 0 : 0);
    const deliveryFee = freeShip ? 0 : baseFee;
    if (freeShip && baseFee > 0) discounts.push({ label: 'Premio ruleta · delivery gratis', amount: 0, note: '−' + money(baseFee) + ' de delivery' });
    const total = Math.max(0, subtotal - disc) + deliveryFee;
    const savings = (regular - subtotal) + disc + (baseFee - deliveryFee);
    const count = cart.reduce((s, c) => s + c.qty, 0);
    return { lines, regular, subtotal, promoSavings: regular - subtotal, discounts, disc, deliveryFee, baseFee, total, savings, gifts, reward, isFirst, known, toThreshold, count, pctOff };
  }

  // ---------- pedidos ----------
  function placeOrder(cart, info) {
    const q = quote(cart, info);
    const id = 'MQG-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    const order = {
      id, date: new Date().toISOString(),
      customer: { name: info.name.trim(), phone: normPhone(info.phone) },
      sede: info.sede, mode: info.mode, address: info.address || '', payment: info.payment, notes: info.notes || '',
      items: q.lines.map((l) => ({ kind: l.kind, id: l.id, name: l.name, detail: l.detail || '', qty: l.qty, unit: l.unit, regular: l.regular })),
      gifts: q.gifts.map((g) => g.label),
      discounts: q.discounts.map((d) => ({ label: d.label, amount: d.amount })),
      regular: q.regular, subtotal: q.subtotal, disc: q.disc, deliveryFee: q.deliveryFee, total: q.total, savings: q.savings,
      status: 'pendiente', spinUsed: false, rewardUsed: q.reward ? q.reward.id : null,
      purchaseNumber: purchases(info.phone) + 1
    };
    // descontar stock de la sede
    cart.forEach((c) => {
      const ids = c.kind === 'pack' ? (pack(c.id) ? pack(c.id).items : []) : [c.id];
      ids.forEach((pid) => { const p = product(pid); if (p) p.stock[info.sede] = Math.max(0, stockOf(p, info.sede) - c.qty); });
    });
    if (q.reward) { const r = db.rewards.find((x) => x.id === q.reward.id); r.status = 'canjeado'; r.redeemedOrder = id; r.redeemedAt = order.date; }
    db.orders.unshift(order);
    save();
    return order;
  }

  function setOrderStatus(id, status) {
    const o = db.orders.find((x) => x.id === id); if (!o) return;
    const was = o.status;
    o.status = status;
    // si se cancela, devolver stock y premio
    if (status === 'cancelado' && was !== 'cancelado') {
      o.items.forEach((it) => {
        const ids = it.kind === 'pack' ? (pack(it.id) ? pack(it.id).items : []) : [it.id];
        ids.forEach((pid) => { const p = product(pid); if (p) p.stock[o.sede] = stockOf(p, o.sede) + it.qty; });
      });
      if (o.rewardUsed) { const r = db.rewards.find((x) => x.id === o.rewardUsed); if (r) { r.status = 'pendiente'; delete r.redeemedOrder; } }
    }
    save();
  }

  // ---------- ruleta ----------
  function spinCheck(orderId, phone) {
    const o = db.orders.find((x) => x.id.toUpperCase() === String(orderId || '').trim().toUpperCase());
    if (!o) return { ok: false, msg: 'No encontramos ese código de pedido.' };
    if (o.customer.phone !== normPhone(phone)) return { ok: false, msg: 'El celular no coincide con el pedido.' };
    if (o.status === 'cancelado') return { ok: false, msg: 'Ese pedido fue cancelado.' };
    if (o.spinUsed) return { ok: false, msg: 'Este pedido ya usó su giro. ¡Te esperamos en tu próxima compra!' };
    return { ok: true, order: o };
  }
  function pickPrize() {
    const list = db.prizes.filter((z) => Number(z.weight) > 0);
    const total = list.reduce((s, z) => s + Number(z.weight), 0);
    let r = Math.random() * total;
    for (const z of list) { r -= Number(z.weight); if (r <= 0) return z; }
    return list[list.length - 1];
  }
  function spin(orderId, phone) {
    const chk = spinCheck(orderId, phone);
    if (!chk.ok) return chk;
    const z = pickPrize();
    chk.order.spinUsed = true;
    const reward = {
      id: uid('R'), code: 'PREMIO-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
      phone: chk.order.customer.phone, name: chk.order.customer.name, orderId: chk.order.id,
      prize: { id: z.id, label: z.label, type: z.type, value: z.value },
      status: 'pendiente', createdAt: new Date().toISOString()
    };
    db.rewards.unshift(reward);
    save();
    return { ok: true, prize: z, reward };
  }

  // ---------- sorteo ----------
  function raffleJoin(e) {
    const month = db.settings.raffleMonth;
    const ph = normPhone(e.phone);
    if (db.raffle.some((x) => x.month === month && x.phone === ph)) return { ok: false, msg: 'Este celular ya está participando en el sorteo de este mes. ¡Suerte!' };
    const entry = { id: uid('S'), nombre: e.nombre.trim(), apellido: e.apellido.trim(), phone: ph, sede: e.sede, month, date: new Date().toISOString() };
    db.raffle.unshift(entry);
    save();
    return { ok: true, entry };
  }

  window.MQG = {
    get db() { return db; },
    CATS: D.CATS,
    save, onChange: (fn) => listeners.push(fn),
    reset() { db = fresh(); save(); },
    replace(newDb) { db = Object.assign(fresh(), newDb); save(); },
    money, normPhone, validPhone, uid,
    product, pack, unitPrice, firstPrice, packRegular, stockOf, packStock,
    purchases, loyaltyFor, pendingRewards, ordersOf, customers,
    quote, placeOrder, setOrderStatus,
    spinCheck, spin, raffleJoin
  };
})();
