/* Suplementos MQG — capa de datos y reglas del negocio.
   Dos modos:
   · EN LÍNEA (Supabase): si js/config.js tiene supabaseUrl y supabaseAnonKey.
     Catálogo, stock, pedidos, premios, sorteo y tarjeta se comparten entre
     todos los clientes y ambas sedes. Los precios y descuentos se vuelven a
     calcular en el servidor al hacer el pedido.
   · DEMO (navegador): si config.js está vacío. Todo se guarda en este navegador. */
(function () {
  const KEY = 'mqg_db_v2';
  const CACHE = 'mqg_cache_v2';
  const D = window.MQG_DEFAULTS;
  const CFG = window.MQG_CONFIG || {};
  const ONLINE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  const sb = ONLINE && window.supabase ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const TABLES = ['orders', 'rewards', 'raffle', 'winners'];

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
      winners: [],
      customers: []          // ficha: {phone, name, birthday 'MM-DD', goal, notes, consent, contactedAt}
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(ONLINE ? CACHE : KEY);
      if (!raw) return fresh();
      const db = JSON.parse(raw);
      const base = fresh();
      for (const k of Object.keys(base)) if (db[k] === undefined) db[k] = base[k];
      db.settings = Object.assign({}, base.settings, db.settings);
      return db;
    } catch (e) { return fresh(); }
  }

  let db = load();
  let status = ONLINE ? (sb ? 'loading' : 'error') : 'local';
  let needs04 = false;
  let admin = false;          // en línea: sesión de administrador con datos privados cargados
  let snap = null;            // última versión guardada en el servidor (para enviar solo lo que cambió)
  const cust = {};            // en línea: datos del cliente por celular {purchases, stamps, rewards…}
  let legacy = false;         // en línea: falta ejecutar 04_fidelidad.sql
  const listeners = [];
  const errListeners = [];
  const mergeListeners = [];
  const emit = () => listeners.forEach((fn) => { try { fn(db); } catch (e) { console.error(e); } });
  const fail = (e) => { const m = errMsg(e); errListeners.forEach((fn) => fn(m)); return m; };
  function errMsg(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Error');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Revisa tu internet e inténtalo otra vez.';
    return m;
  }

  function save() {
    if (!ONLINE) {
      try { localStorage.setItem(KEY, JSON.stringify(db)); }
      catch (e) { alert('No se pudo guardar: el almacenamiento del navegador está lleno. Usa imágenes más livianas o enlaces a imágenes.'); }
    } else if (admin) {
      queueSync();
    }
    emit();
  }
  if (!ONLINE) window.addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); emit(); } });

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
  // precio regular que se muestra: el del flyer si lo pusiste (incluye el valor del regalo), si no la suma de los productos
  const packShown = (pk) => (Number(pk.regular) > 0 ? Number(pk.regular) : packRegular(pk));
  // Instagram de cada sede (si la sede no tiene, el general)
  const igOf = (k) => (db.sedes[k] && db.sedes[k].instagram) || ((D.sedes[k] || {}).instagram) || db.settings.instagram;
  const stockOf = (p, sede) => (p.stock && p.stock[sede]) || 0;
  // stock libre (Configuración → Control de stock): todo sale disponible y los pedidos no descuentan.
  // En línea solo vale si ya se ejecutó el archivo 11 (si no, la base de datos rechazaría el pedido).
  const has11 = () => !ONLINE || !!db.settings.v11;
  const stockFree = () => !!db.settings.noStock && has11();
  const availOf = (p, sede) => (stockFree() ? 99 : stockOf(p, sede));
  const packStock = (pk, sede) => Math.min(...pk.items.map((id) => (product(id) ? availOf(product(id), sede) : 0)));
  const normDni = (s) => String(s || '').replace(/\D/g, '');
  const validDni = (s) => /^\d{8}$/.test(normDni(s));
  // en línea: ¿ya se ejecutó 05_promos_dni.sql? (promos de verano, DNI y ruleta nueva)
  const has05 = () => !ONLINE || !!db.settings.v05;
  const has06 = () => !ONLINE || !!db.settings.v06;
  const has12 = () => !ONLINE || !!db.settings.v12;   // 12_descuentos_clientes.sql: descuento inteligente, reinicio de clientes
  const has13 = () => !ONLINE || !!db.settings.v13;   // 13_fechas_promos.sql: promos con fecha de inicio y fin
  const has14 = () => !ONLINE || !!db.settings.v14;   // 14_ventas_premios.sql: venta en tienda con productos, DNI en la web y control de premios
  const has15 = () => !ONLINE || !!db.settings.v15;   // 15_caja.sql: guarda cuándo se pagó cada pedido de la web
  // fechas de una promo (from / to, 'AAAA-MM-DD', las dos incluidas) con la hora de Perú
  const todayPE = () => new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10);
  const packWhen = (pk) => { const t = todayPE(); return pk.to && pk.to < t ? 'fin' : pk.from && pk.from > t ? 'pronto' : 'ok'; };
  const packLive = (pk) => pk.active !== false && packWhen(pk) === 'ok';
  // precio de la promo: con round 9.90 va al precio terminado en 9.90 más cercano (438 − 30 = 408 → 409.90)
  function comboPrice(reg, off, cb) {
    const v = reg - (Number(off) || 0); let r;
    if (cb && cb.round === '9.90' && has06()) { r = Math.round((v - 9.9) / 10) * 10 + 9.9; if (r >= reg) r = v; }
    else r = v - (Number(cb && cb.cents) || 0);
    return Math.max(0, Math.round(r * 100) / 100);
  }

  // ---------- promos proteína + quemador ----------
  // precio = proteína + quemador − descuento del quemador − céntimos (S/ 300 − 30 − 0.10 = S/ 269.90)
  function comboCfg() { const c = db.settings.combo; return has05() && c && c.active !== false ? c : null; }
  function comboOf(c) {
    const cb = comboCfg(); if (!cb || !(cb.proteins || []).includes(c.id)) return null;
    const bz = (cb.burners || []).find((x) => x.id === c.burner);
    const p = product(c.id), b = product(c.burner);
    if (!bz || !p || !b || p.active === false || b.active === false) return null;
    const gifts = cb.gifts || [], gift = gifts.includes(c.gift) ? c.gift : (gifts[0] || '');
    const regular = p.price + b.price;
    return { p, b, off: Number(bz.off) || 0, gift, regular, price: comboPrice(regular, bz.off, cb) };
  }
  // productos que lleva una línea del carrito y cuántas se pueden pedir en la sede
  const itemIds = (c) => (c.kind === 'pack' ? (pack(c.id) ? pack(c.id).items : []) : c.kind === 'combo' ? [c.id, c.burner] : [c.id]);
  function lineStock(c, sede) { const ids = itemIds(c); return ids.length ? Math.min(...ids.map((id) => (product(id) ? availOf(product(id), sede) : 0))) : 0; }

  // ---------- clientes y fidelización ----------
  const remoteCustomer = () => ONLINE && !admin;
  const dniOf = (phone) => normDni(profile(phone).dni);
  // el cliente se identifica con su celular (9 dígitos) o con su DNI (8 dígitos)
  const isDniKey = (v) => !validPhone(v) && validDni(v);
  const validKey = (v) => validPhone(v) || (has14() && validDni(v));
  const custKey = (phone, dni) => (isDniKey(phone) ? '|' + normDni(phone) : normPhone(phone) + '|' + (validDni(dni) ? normDni(dni) : ''));
  const custOf = (phone, dni) => cust[custKey(phone, dni)] || cust[custKey(phone)];
  // celulares de la misma persona: el suyo y los que se usaron con su DNI
  function phonesOf(phone, dni) {
    const ph = normPhone(phone), byDni = isDniKey(phone), d = byDni ? normDni(phone) : validDni(dni) ? normDni(dni) : dniOf(ph), set = new Set(byDni ? [] : [ph]);
    if (validDni(d)) {
      db.customers.forEach((c) => { if (normDni(c.dni) === d) set.add(c.phone); });
      db.orders.forEach((o) => { if (o.customer.dni === d) set.add(o.customer.phone); });
    }
    return set;
  }
  function ordersOf(phone, dni) {
    if (remoteCustomer()) return [];
    const set = phonesOf(phone, dni);
    return db.orders.filter((o) => set.has(o.customer.phone) && o.status !== 'cancelado');
  }
  function purchases(phone, dni) {
    if (remoteCustomer()) { const c = custOf(phone, dni); return c ? c.purchases : 0; }
    return ordersOf(phone, dni).length;
  }
  // ---- sellos: pedidos ENTREGADOS que llegaron a la compra mínima (el pedido guarda "stamp")
  const isOpen = (o) => o.status !== 'cancelado' && o.status !== 'entregado';
  const stampMin = () => (remoteCustomer() && legacy ? 0 : Math.max(0, Number(db.settings.stampMin) || 0));
  function stamps(phone, dni) {
    if (remoteCustomer()) { const c = custOf(phone, dni); return c ? c.stamps : 0; }
    return ordersOf(phone, dni).filter((o) => o.status === 'entregado' && o.stamp !== false).length;
  }
  // sellos en camino: pedidos que sumarán uno al entregarse
  function openStamps(phone, dni) {
    if (remoteCustomer()) { const c = custOf(phone, dni); return c ? c.openStamps : 0; }
    return ordersOf(phone, dni).filter((o) => isOpen(o) && o.stamp !== false).length;
  }
  // ¿ya hay un pedido en camino usando el descuento de la tarjeta?
  function loyaltyOpen(phone, dni) {
    if (remoteCustomer()) { const c = custOf(phone, dni); return !!(c && c.loyaltyOpen); }
    return ordersOf(phone, dni).some((o) => isOpen(o) && o.loyaltyPos);
  }
  // descuento que toca con n sellos ya ganados (ciclo de 10)
  function loyaltyAt(n) {
    const pos = (n % 10) + 1, st = db.settings;
    if (pos === 5 && st.loyalty5 > 0) return { pos, pct: st.loyalty5, label: '5ª compra' };
    if (pos === 10 && st.loyalty10 > 0) return { pos, pct: st.loyalty10, label: '10ª compra' };
    return null;
  }
  const loyaltyFor = (phone, dni) => (loyaltyOpen(phone, dni) ? null : loyaltyAt(stamps(phone, dni)));
  const profile = (phone) => db.customers.find((c) => c.phone === normPhone(phone)) || {};
  // premios pendientes, el más antiguo primero (es el que se usa en la próxima compra)
  function pendingRewards(phone, dni) {
    if (remoteCustomer()) { const c = custOf(phone, dni); return c ? c.rewards : []; }
    const set = phonesOf(phone, dni);
    return db.rewards.filter((r) => set.has(r.phone) && r.status === 'pendiente').slice().reverse();
  }
  // todos los premios visibles del cliente (en la tienda en línea solo llegan los pendientes)
  function rewardsOf(phone) {
    if (remoteCustomer()) return pendingRewards(phone);
    const set = phonesOf(phone);
    return db.rewards.filter((r) => set.has(r.phone) && r.status !== 'anulado');
  }
  function customers() {
    const map = {};
    db.orders.forEach((o) => {
      const k = o.customer.phone;
      if (!map[k]) map[k] = { phone: k, name: o.customer.name, orders: 0, spent: 0, last: o.date, sede: o.sede, dni: '' };
      if (o.customer.dni && (!map[k].dni || o.date >= map[k].last)) map[k].dni = o.customer.dni;
      if (o.status !== 'cancelado') { map[k].orders++; map[k].spent += o.total; }
      if (o.date > map[k].last) { map[k].last = o.date; map[k].name = o.customer.name; map[k].sede = o.sede; }
    });
    return Object.values(map).map((c) => {
      const p = profile(c.phone);
      return Object.assign(c, { name: p.name || c.name, dni: normDni(p.dni) || c.dni, stamps: stamps(c.phone), loyalty: loyaltyFor(c.phone), profile: p });
    }).sort((a, b) => b.last.localeCompare(a.last));
  }
  // en línea: trae del servidor las compras y premios de un celular
  async function loadCustomer(phone, dni) {
    const ph = normPhone(phone);
    if (!remoteCustomer() || !validKey(ph) || !sb) return null;
    const k = custKey(ph, has14() ? dni : '');
    const { data, error } = await sb.rpc('get_customer', has14() ? { p_phone: ph, p_dni: validDni(dni) ? normDni(dni) : null } : { p_phone: ph });
    if (error) { fail(error); return null; }
    legacy = data.stamps === undefined;      // la base todavía no tiene 04_fidelidad.sql: reglas anteriores
    cust[k] = { purchases: data.purchases || 0, stamps: legacy ? data.purchases || 0 : data.stamps, openStamps: data.openStamps || 0, loyaltyOpen: !!data.loyaltyOpen, rewards: data.rewards || [], at: Date.now() };
    emit();
    return cust[k];
  }
  const customerLoaded = (phone, dni) => !remoteCustomer() || !!cust[custKey(phone, has14() ? dni : '')];

  // ---------- descuento inteligente (productos agregados uno por uno) ----------
  // Las promos son la base. Se comparan dos caminos y se queda el que más le conviene al cliente:
  //  A) los productos sueltos que forman una promo activa pagan el precio de esa promo (con su regalo),
  //     y lo que sobra puede ganar el descuento por monto;
  //  B) todo lo suelto gana solo el descuento por monto.
  // Descuento por monto: desde "min" con "units" productos → "off"; si se parece a una promo
  // (mismas categorías) y llega a "simMin" → "simOff". Igual en la base de datos (mqg_smart).
  const SMART = { on: true, min: 180, off: 30, units: 2, simMin: 120, simOff: 20 };
  function smartCfg() { const c = Object.assign({}, SMART, db.settings.smart); return has12() && c.on !== false ? c : null; }
  const num = (v) => Number(v) || 0;
  const activePacks = () => db.packs.filter((pk) => packLive(pk) && pk.items.length > 1);
  const looseSum = (q) => Object.keys(q).reduce((s, id) => s + unitPrice(product(id)) * q[id], 0);
  function smartLevel(q, cfg) {
    const ids = Object.keys(q).filter((id) => q[id] > 0), units = ids.reduce((s, id) => s + q[id], 0), sum = looseSum(q);
    if (units < Math.max(1, num(cfg.units))) return 0;
    if (num(cfg.off) > 0 && sum >= num(cfg.min)) return Math.min(num(cfg.off), sum);
    if (num(cfg.simOff) > 0 && sum >= num(cfg.simMin)) {
      const cats = new Set(ids.map((id) => product(id).cat));
      if (activePacks().some((pk) => { const pc = new Set(pk.items.map((id) => (product(id) || {}).cat)); return pc.size > 1 && [...pc].every((c) => cats.has(c)); })) return Math.min(num(cfg.simOff), sum);
    }
    return 0;
  }
  // cart → { off, matches: [{ name, save, gift }], level }
  function smartOf(cart, firstPct) {
    const none = { off: 0, matches: [], level: 0 }, cfg = smartCfg(); if (!cfg) return none;
    const loose = {};
    cart.forEach((c) => { if (c.kind !== 'pack' && c.kind !== 'combo' && product(c.id)) loose[c.id] = (loose[c.id] || 0) + c.qty; });
    if (!Object.keys(loose).length) return none;
    const left = Object.assign({}, loose), matches = []; let saved = 0;
    const packs = activePacks(), cb = comboCfg();
    for (let n = 0; n < 20; n++) {
      let best = null;
      packs.forEach((pk) => {
        const need = {}; pk.items.forEach((id) => { need[id] = (need[id] || 0) + 1; });
        if (!Object.keys(need).every((id) => product(id) && (left[id] || 0) >= need[id])) return;
        const save = Math.round((looseSum(need) - pk.price) * 100) / 100;
        if (save > 0 && (!best || save > best.save)) best = { name: pk.name, save, gift: pk.gift || '', need };
      });
      if (cb) (cb.proteins || []).forEach((a) => (cb.burners || []).forEach((b) => {
        if (!(left[a] > 0) || !(left[b.id] > 0) || a === b.id) return;
        const k = comboOf({ id: a, burner: b.id }); if (!k) return;
        const save = Math.round((unitPrice(k.p) + unitPrice(k.b) - k.price) * 100) / 100;
        if (save > 0 && (!best || save > best.save)) best = { name: 'Promo ' + k.p.name + ' + ' + k.b.name, save, gift: (cb.gifts || []).length ? '1 a escoger: ' + cb.gifts.join(' / ') : '', need: { [a]: 1, [b.id]: 1 } };
      }));
      if (!best) break;
      Object.keys(best.need).forEach((id) => { left[id] -= best.need[id]; });
      saved += best.save; matches.push({ name: best.name, save: best.save, gift: best.gift });
    }
    const all = looseSum(loose), rest = looseSum(left), pct = num(firstPct) / 100;
    const lvRest = smartLevel(left, cfg), lvAll = smartLevel(loose, cfg);
    // el 5 % de la 1ra compra solo cuenta en lo que no entró en una promo
    const a = saved + lvRest + pct * (rest - lvRest), b = lvAll + pct * (all - lvAll);
    if (matches.length && a >= b - 0.001) return { off: saved + lvRest, matches, level: lvRest, base: rest - lvRest };
    return { off: lvAll, matches: [], level: lvAll, base: all - lvAll };
  }
  // qué le falta al cliente para ganar más: completar una promo o llegar al monto
  function smartHint(cart, sede) {
    const cfg = smartCfg(); if (!cfg) return null;
    const now = smartOf(cart, 0), loose = {};
    cart.forEach((c) => { if (c.kind === 'product' && product(c.id)) loose[c.id] = (loose[c.id] || 0) + c.qty; });
    if (!Object.keys(loose).length || now.matches.length) return null;
    let best = null;
    activePacks().forEach((pk) => {
      const miss = pk.items.filter((id) => !loose[id]); if (miss.length !== 1 || miss.length === pk.items.length) return;
      const p = product(miss[0]); if (!p || p.active === false || availOf(p, sede) <= 0) return;
      const save = looseSum(pk.items.reduce((o, id) => { if (product(id)) o[id] = (o[id] || 0) + 1; return o; }, {})) - pk.price;
      if (save > now.off && (!best || save > best.save + 0.001 || (Math.abs(save - best.save) < 0.001 && unitPrice(p) < unitPrice(best.p)))) best = { p, save, price: pk.price, name: pk.name, gift: pk.gift || '' };
    });
    const sum = looseSum(loose), units = Object.values(loose).reduce((s, n) => s + n, 0);
    const amount = num(cfg.off) > now.off ? { missing: Math.max(0, num(cfg.min) - sum), units: Math.max(0, num(cfg.units) - units), off: num(cfg.off), pct: Math.min(100, sum / Math.max(1, num(cfg.min)) * 100) } : null;
    return best || amount ? { pack: best, amount } : null;
  }

  // ---------- cálculo del carrito ----------
  // cart: [{kind:'product'|'pack', id, qty}]
  function quote(cart, opts) {
    opts = opts || {};
    const sede = opts.sede || 'moquegua';
    const phone = normPhone(opts.phone);
    const known = validPhone(phone) || isDniKey(phone);
    const dni = validDni(opts.dni) ? normDni(opts.dni) : '';
    const lines = [];
    let regular = 0, subtotal = 0, prodSub = 0;
    const gifts = [];
    cart.forEach((c) => {
      if (c.kind === 'pack') {
        const pk = pack(c.id); if (!pk) return;
        const reg = packRegular(pk);
        lines.push({ ...c, name: pk.name, unit: pk.price, regular: reg, img: product(pk.items[0]) ? product(pk.items[0]).thumb : '', stock: packStock(pk, sede) });
        regular += reg * c.qty; subtotal += pk.price * c.qty;
        if (pk.gift) gifts.push({ label: pk.gift + (c.qty > 1 ? ' ×' + c.qty : ''), from: pk.name });
      } else if (c.kind === 'combo') {
        const k = comboOf(c); if (!k) return;
        lines.push({ ...c, gift: k.gift, name: 'Promo ' + k.p.name + ' + ' + k.b.name, detail: k.p.detail, unit: k.price, regular: k.regular, img: k.p.thumb, img2: k.b.thumb, stock: lineStock(c, sede) });
        regular += k.regular * c.qty; subtotal += k.price * c.qty;
        if (k.gift) gifts.push({ label: k.gift + (c.qty > 1 ? ' ×' + c.qty : ''), from: 'Promo ' + k.p.name });
      } else {
        const p = product(c.id); if (!p) return;
        const u = unitPrice(p);
        lines.push({ ...c, name: p.name, detail: p.detail, unit: u, regular: p.price, img: p.thumb, stock: availOf(p, sede) });
        regular += p.price * c.qty; subtotal += u * c.qty; prodSub += u * c.qty;
        if (p.gift) gifts.push({ label: p.gift + (c.qty > 1 ? ' ×' + c.qty : ''), from: p.name });
      }
    });

    const discounts = [];
    const isFirst = known && purchases(phone, dni) === 0;
    const smart = opts.noSmart ? { off: 0, matches: [], level: 0 } : smartOf(cart, isFirst ? db.settings.firstPct : 0);
    smart.matches.forEach((m) => {
      discounts.push({ label: 'Armaste: ' + m.name, amount: m.save });
      if (m.gift) gifts.push({ label: m.gift, from: m.name });
    });
    if (smart.level > 0) discounts.push({ label: 'Descuento por juntar productos', amount: smart.level });
    let pctOff = 0, loyaltyPos = null, loyaltyMissing = 0;
    const stamp = subtotal >= stampMin();          // ¿esta compra gana sello?
    const firstBase = smart.off > 0 ? smart.base : has05() ? prodSub : subtotal; // el 5 % es para los productos por unidad que no entraron en una promo
    if (isFirst && db.settings.firstPct > 0) {
      if (firstBase > 0) {
        pctOff = db.settings.firstPct;
        discounts.push({ label: '1ra compra web −' + db.settings.firstPct + '%', amount: Math.round(firstBase * db.settings.firstPct) / 100 });
      }
    } else if (known) {
      const l = loyaltyFor(phone, dni);
      if (l && !stamp) loyaltyMissing = stampMin() - subtotal;
      else if (l) { pctOff = l.pct; loyaltyPos = l.pos; discounts.push({ label: 'Tarjeta MQG · ' + l.label + ' −' + l.pct + '%', amount: (subtotal - smart.off) * l.pct / 100 }); }
    }

    let reward = null, freeShip = false;
    if (known && subtotal > 0) {
      reward = pendingRewards(phone, has14() ? dni : '')[0] || null;
      if (reward) {
        const z = reward.prize;
        if (z.type === 'pct') discounts.push({ label: 'Premio ruleta −' + z.value + '%', amount: subtotal * z.value / 100 });
        else if (z.type === 'amt') discounts.push({ label: 'Premio ruleta −' + money(z.value), amount: Math.min(z.value, subtotal) });
        else if (z.type === 'gift') gifts.push({ label: z.value, from: 'Premio ruleta' });
        else if (z.type === 'ship') freeShip = true;
      }
    }

    const thresholdGift = !opts.store && db.settings.giftThreshold > 0 && subtotal >= db.settings.giftThreshold;
    if (thresholdGift && db.settings.thresholdGift) gifts.push({ label: db.settings.thresholdGift, from: 'Compra mayor a ' + money(db.settings.giftThreshold) });
    const toThreshold = db.settings.giftThreshold > 0 ? Math.max(0, db.settings.giftThreshold - subtotal) : 0;

    const disc = Math.min(subtotal, discounts.reduce((s, d) => s + d.amount, 0));
    const baseFee = opts.mode === 'recojo' ? 0 : (db.sedes[sede] ? Number(db.sedes[sede].deliveryFee) || 0 : 0);
    const deliveryFee = freeShip ? 0 : baseFee;
    if (freeShip && baseFee > 0) discounts.push({ label: 'Premio ruleta · delivery gratis', amount: 0, note: '−' + money(baseFee) + ' de delivery' });
    const total = Math.max(0, subtotal - disc) + deliveryFee;
    const savings = (regular - subtotal) + disc + (baseFee - deliveryFee);
    const count = cart.reduce((s, c) => s + c.qty, 0);
    return { lines, regular, subtotal, prodSub, promoSavings: regular - subtotal, smart, discounts, disc, deliveryFee, baseFee, total, savings, gifts, reward, isFirst, known, toThreshold, count, pctOff, stamp, loyaltyPos, loyaltyMissing, toStamp: Math.max(0, stampMin() - subtotal) };
  }

  function putProfile(p) { db.customers = db.customers.filter((c) => c.phone !== p.phone); db.customers.unshift(p); return p; }

  // ---------- pedidos ----------
  function placeOrderLocal(cart, info) {
    if (String(info.dni || '').trim() && !validDni(info.dni)) throw new Error('El DNI debe tener 8 números.');
    const dniIn = validDni(info.dni) ? normDni(info.dni) : '', dniOld = dniOf(info.phone), dniCard = dniIn || dniOld;
    const q = quote(cart, Object.assign({}, info, { dni: dniCard }));
    const id = 'MQG-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    const order = {
      id, date: new Date().toISOString(), source: 'web',
      customer: Object.assign({ name: info.name.trim(), phone: normPhone(info.phone) }, dniCard ? { dni: dniCard } : {}),
      sede: info.sede, mode: info.mode, address: info.address || '', payment: info.payment, notes: info.notes || '',
      items: q.lines.map((l) => Object.assign({ kind: l.kind, id: l.id, name: l.name, detail: l.detail || '', qty: l.qty, unit: l.unit, regular: l.regular,
        items: itemIds(l).slice() }, l.kind === 'combo' ? { burner: l.burner, gift: l.gift } : {})),
      gifts: q.gifts.map((g) => g.label),
      discounts: q.discounts.map((d) => ({ label: d.label, amount: d.amount })),
      regular: q.regular, subtotal: q.subtotal, disc: q.disc, deliveryFee: q.deliveryFee, total: q.total, savings: q.savings,
      status: 'pendiente', spinUsed: false, rewardUsed: q.reward ? q.reward.id : null,
      purchaseNumber: purchases(info.phone, dniCard) + 1, stamp: q.stamp, loyaltyPos: q.loyaltyPos
    };
    if (dniIn && dniOld && dniIn !== dniOld) order.dniWarn = 'DNI distinto al de su ficha (' + dniOld + ')';
    else if (dniIn && db.customers.some((c) => normDni(c.dni) === dniIn && c.phone !== order.customer.phone)) order.dniWarn = 'Ese DNI ya se usó con otro celular';
    if (info.profile && info.profile.consent) {
      const old = profile(info.phone), nw = { phone: normPhone(info.phone), consent: true, consentAt: old.consentAt || order.date };
      ['birthday', 'goal'].forEach((k) => { if (info.profile[k]) nw[k] = info.profile[k]; if (old[k]) nw[k] = old[k]; });
      putProfile(Object.assign({}, old, nw));
    }
    if (dniIn && !dniOld) putProfile(Object.assign({}, profile(info.phone), { phone: order.customer.phone, dni: dniIn }));
    if (stockFree()) order.stockFree = true;
    else cart.forEach((c) => {
      itemIds(c).forEach((pid) => { const p = product(pid); if (p) p.stock[info.sede] = Math.max(0, stockOf(p, info.sede) - c.qty); });
    });
    if (q.reward) { const r = db.rewards.find((x) => x.id === q.reward.id); r.status = 'canjeado'; r.redeemedOrder = id; r.redeemedAt = order.date; }
    db.orders.unshift(order);
    save();
    return order;
  }
  async function placeOrder(cart, info) {
    if (!ONLINE) return placeOrderLocal(cart, info);
    if (!sb) throw new Error('No se pudo conectar con la tienda. Revisa tu internet y recarga la página.');
    const { data, error } = await sb.rpc('place_order', {
      p_cart: cart.map((c) => Object.assign({ kind: c.kind, id: c.id, qty: c.qty }, c.kind === 'combo' ? { burner: c.burner, gift: c.gift } : {})),
      p_info: { name: info.name, phone: info.phone, sede: info.sede, mode: info.mode, address: info.address || '', payment: info.payment, notes: info.notes || '', profile: info.profile || null, dni: info.dni || '' }
    });
    if (error) throw new Error(errMsg(error));
    loadCustomer(info.phone, info.dni);
    refreshStock();
    return data;
  }

  function setOrderStatusLocal(o, status) {
    const was = o.status;
    o.status = status;
    if (status === 'entregado' && was !== 'entregado') o.paidAt = new Date().toISOString();
    else if (was === 'entregado' && status !== 'entregado' && status !== 'cancelado') delete o.paidAt;
    if (status === 'cancelado' && was !== 'cancelado') {
      if (!o.stockFree) o.items.forEach((it) => {
        const ids = it.items || (it.kind === 'pack' ? (pack(it.id) ? pack(it.id).items : []) : [it.id]);
        ids.forEach((pid) => { const p = product(pid); if (p) p.stock[o.sede] = stockOf(p, o.sede) + it.qty; });
      });
      if (o.rewardUsed) { const r = db.rewards.find((x) => x.id === o.rewardUsed); if (r) { const src = db.orders.find((x) => x.id === r.orderId); r.status = src && src.status === 'cancelado' ? 'anulado' : 'pendiente'; delete r.redeemedOrder; delete r.redeemedAt; } }
      // el premio que ganó con este pedido se anula, si todavía no lo usó
      db.rewards.filter((r) => r.orderId === o.id && r.status === 'pendiente').forEach((r) => { r.status = 'anulado'; r.voidedAt = new Date().toISOString(); });
    }
    save();
    const used = status === 'cancelado' && db.rewards.find((r) => r.orderId === o.id && r.status === 'canjeado');
    return { notice: used ? 'Ojo: el premio de ruleta de este pedido ya se usó (' + (used.redeemedOrder || 'tienda') + ').' : '' };
  }
  async function setOrderStatus(id, status) {
    const o = db.orders.find((x) => x.id === id); if (!o) return;
    if (!ONLINE) return setOrderStatusLocal(o, status);
    await syncing;
    const { data, error } = await sb.rpc('admin_set_status', { p_id: id, p_status: status });
    if (error) throw new Error(errMsg(error));
    const notice = data.notice || ''; delete data.notice;
    Object.assign(o, data);
    snap.orders[id] = JSON.stringify(o);
    if (status === 'cancelado') await adminLoad(true); else emit();
    return { notice };
  }

  // ---------- caja: lo que ya se cobró ----------
  const dayPE = (iso) => new Date(new Date(iso).getTime() - 5 * 36e5).toISOString().slice(0, 10);
  const paidAt = (o) => o.paidAt || o.date;                                   // el día en que entró la plata
  const paidBy = (o) => o.createdBy || o.paidBy || o.updatedBy || '';         // quién cobró
  // junta los pedidos por lo que diga key(o); orden: de mayor a menor monto
  function sumBy(list, key) {
    const m = new Map();
    list.forEach((o) => { const k = key(o), g = m.get(k) || { k, n: 0, total: 0 }; g.n++; g.total = r2(g.total + o.total); m.set(k, g); });
    return Array.from(m.values()).sort((a, b) => b.total - a.total || String(a.k).localeCompare(String(b.k)));
  }
  function soldItems(list) {
    const m = new Map();
    list.forEach((o) => o.items.forEach((it) => { const k = it.name + (it.detail && it.kind !== 'pack' ? ' · ' + it.detail : ''), g = m.get(k) || { k, n: 0, total: 0 }; g.n += it.qty; g.total = r2(g.total + (Number(it.unit) || 0) * it.qty); m.set(k, g); }));
    return Array.from(m.values()).sort((a, b) => b.n - a.n || b.total - a.total);
  }
  // from / to: 'AAAA-MM-DD', los dos incluidos, con la hora de Perú
  function cash(o) {
    const mine = db.orders.filter((x) => canSede(x.sede) && (!o.sede || x.sede === o.sede)), list = mine.filter((x) => { if (x.status !== 'entregado') return false; const d = dayPE(paidAt(x)); return d >= o.from && d <= o.to; })
      .sort((a, b) => new Date(paidAt(b)) - new Date(paidAt(a)));
    const due = mine.filter((x) => x.status !== 'entregado' && x.status !== 'cancelado'), sum = (l, f) => r2(l.reduce((s, x) => s + (Number(f(x)) || 0), 0));
    const days = []; for (let t = Date.parse(o.from); t <= Date.parse(o.to) && days.length < 400; t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
    const byDay = sumBy(list, (x) => dayPE(paidAt(x)));
    return { list, n: list.length, total: sum(list, (x) => x.total), delivery: sum(list, (x) => x.deliveryFee), efectivo: sum(list.filter((x) => /efectivo/i.test(x.payment || '')), (x) => x.total),
      byPay: sumBy(list, (x) => x.payment || 'Sin anotar'), bySede: sumBy(list, (x) => x.sede), bySeller: sumBy(list, (x) => paidBy(x) || 'Sin registrar'), days: days.map((k) => byDay.find((g) => g.k === k) || { k, n: 0, total: 0 }),
      due: due.length, dueTotal: sum(due, (x) => x.total) };
  }

  // ---------- ruleta ----------
  function spinCheckLocal(orderId, phone) {
    const o = db.orders.find((x) => x.id.toUpperCase() === String(orderId || '').trim().toUpperCase());
    if (!o) return { ok: false, msg: 'No encontramos ese código de pedido.' };
    if (isDniKey(phone)) {
      if (o.customer.dni !== normDni(phone) && dniOf(o.customer.phone) !== normDni(phone)) return { ok: false, msg: 'El DNI no coincide con el pedido. Prueba con el celular de la compra.' };
    } else if (o.customer.phone !== normPhone(phone)) return { ok: false, msg: 'El celular no coincide con el pedido.' };
    if (o.status === 'cancelado') return { ok: false, msg: 'Ese pedido fue cancelado.' };
    if (o.status !== 'entregado') return { ok: false, wait: true, msg: 'Tu giro se activa cuando tu pedido esté pagado. Guarda tu código ' + o.id + ' y vuelve ese día.' };
    if (o.spinUsed) return { ok: false, msg: 'Este pedido ya usó su giro. ¡Te esperamos en tu próxima compra!' };
    return { ok: true, order: o };
  }
  function pickPrize(order) {
    const list = db.prizes.filter((z) => Number(z.weight) > 0 && !(z.type === 'retry' && (order.retries || 0) >= 3));
    if (!list.length) return null;
    const total = list.reduce((s, z) => s + Number(z.weight), 0);
    let r = Math.random() * total;
    for (const z of list) { r -= Number(z.weight); if (r <= 0) return z; }
    return list[list.length - 1];
  }
  async function spinCheck(orderId, phone) {
    if (!ONLINE) return spinCheckLocal(orderId, phone);
    if (!sb) return { ok: false, msg: 'Sin conexión con la tienda.' };
    const { data, error } = await sb.rpc('spin', { p_order: String(orderId || ''), p_phone: String(phone || ''), p_dry: true });
    if (error) return { ok: false, msg: errMsg(error) };
    return data;
  }
  async function spin(orderId, phone) {
    if (!ONLINE) {
      const chk = spinCheckLocal(orderId, phone);
      if (!chk.ok) return chk;
      const z = pickPrize(chk.order);
      if (!z) return { ok: false, msg: 'La ruleta no tiene premios configurados.' };
      // "Vuelve a intentarlo": no gasta el giro (máximo 3 por pedido)
      if (z.type === 'retry') { chk.order.retries = (chk.order.retries || 0) + 1; save(); return { ok: true, prize: z, reward: null, again: true }; }
      chk.order.spinUsed = true;
      if (z.type === 'none') { chk.order.spinResult = 'none'; save(); return { ok: true, prize: z, reward: null }; }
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
    if (!sb) return { ok: false, msg: 'Sin conexión con la tienda.' };
    const { data, error } = await sb.rpc('spin', { p_order: String(orderId || ''), p_phone: String(phone || ''), p_dry: false });
    if (error) return { ok: false, msg: errMsg(error) };
    if (data.ok) loadCustomer(phone);
    return data;
  }

  // ---------- sorteo ----------
  async function raffleJoin(e) {
    if (ONLINE) {
      if (!sb) return { ok: false, msg: 'Sin conexión con la tienda.' };
      const { data, error } = await sb.rpc('raffle_join', { p_entry: { nombre: e.nombre, apellido: e.apellido, phone: e.phone, sede: e.sede } });
      if (error) return { ok: false, msg: errMsg(error) };
      return data;
    }
    const month = db.settings.raffleMonth;
    const ph = normPhone(e.phone);
    if (db.raffle.some((x) => x.month === month && x.phone === ph)) return { ok: false, msg: 'Este celular ya está participando en el sorteo de este mes. ¡Suerte!' };
    const entry = { id: uid('S'), nombre: e.nombre.trim(), apellido: e.apellido.trim(), phone: ph, sede: e.sede, month, date: new Date().toISOString() };
    db.raffle.unshift(entry);
    save();
    return { ok: true, entry };
  }

  // =====================================================================
  //  EN LÍNEA: lectura del catálogo, sesión de admin y sincronización
  // =====================================================================
  const SEDES = () => Object.keys(db.sedes);
  function catalogData(d) {
    const settings = Object.assign({}, d.settings); delete settings.adminPin;
    return { products: d.products.map((p) => { const c = Object.assign({}, p); delete c.stock; return c; }), packs: d.packs, sedes: d.sedes, prizes: d.prizes, settings };
  }
  function stockRows(d) {
    const rows = [];
    d.products.forEach((p) => Object.keys(d.sedes).forEach((s) => rows.push({ product_id: p.id, sede: s, qty: Math.max(0, Math.round(Number(stockOf(p, s)) || 0)) })));
    return rows;
  }
  function applyCatalog(data, rows) {
    const st = {};
    (rows || []).forEach((r) => { (st[r.product_id] = st[r.product_id] || {})[r.sede] = r.qty; });
    db.products = (data.products || []).map((p) => Object.assign({}, p, { stock: Object.assign({}, st[p.id] || {}) }));
    db.packs = data.packs || [];
    db.sedes = data.sedes || clone(D.sedes);
    db.prizes = data.prizes || [];
    db.settings = Object.assign({}, D.settings, data.settings || {});
    delete db.settings.adminPin;
  }
  function writeCache() {
    try { localStorage.setItem(CACHE, JSON.stringify(Object.assign({}, db, { orders: [], rewards: [], raffle: [], winners: [], customers: [] }))); } catch (e) { /* sin espacio: no pasa nada */ }
  }
  async function fetchAll(table, order) {
    let out = [], from = 0;
    for (;;) {
      let q = sb.from(table).select('*');
      if (order) q = q.order(order, { ascending: false });
      const { data, error } = await q.range(from, from + 999);
      if (error) throw error;
      out = out.concat(data);
      if (data.length < 1000) return out;
      from += 1000;
    }
  }
  async function fetchCatalog() {
    const [c, rows] = await Promise.all([sb.from('catalog').select('data').eq('id', 1).maybeSingle(), fetchAll('stock')]);
    if (c.error) throw c.error;
    if (!c.data) { status = 'empty'; emit(); return false; }
    applyCatalog(c.data.data, rows);
    status = 'ready';
    writeCache();
    return true;
  }
  async function refreshStock() {
    if (!sb || status !== 'ready') return;
    try {
      const rows = await fetchAll('stock');
      const st = {}; rows.forEach((r) => { (st[r.product_id] = st[r.product_id] || {})[r.sede] = r.qty; });
      db.products.forEach((p) => { p.stock = Object.assign({}, st[p.id] || {}); });
      if (snap) snap.stock = stockMap(db);
      writeCache(); emit();
    } catch (e) { /* se reintentará en la próxima carga */ }
  }
  const stockMap = (d) => { const m = {}; stockRows(d).forEach((r) => { m[r.product_id + '|' + r.sede] = r.qty; }); return m; };
  function takeSnap() {
    snap = { catalog: JSON.stringify(catalogData(db)), stock: stockMap(db) };
    TABLES.forEach((t) => { snap[t] = {}; db[t].forEach((r) => { snap[t][r.id] = JSON.stringify(r); }); });
  }

  // ---------- dos personas editando a la vez ----------
  // Se compara lo que había al abrir (base), lo mío y lo que hay ahora en el servidor, y se juntan los dos cambios.
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const canon = (x) => JSON.stringify(x, (k, v) => (isObj(v) ? Object.keys(v).sort().reduce((o, j) => { o[j] = v[j]; return o; }, {}) : v));
  const same = (a, b) => canon(a) === canon(b);
  const byId = (a) => Array.isArray(a) && a.every((x) => isObj(x) && x.id != null);
  function merge3(base, mine, theirs, hit, name) {
    if (same(mine, base)) return theirs;
    if (same(theirs, base) || same(mine, theirs)) return mine;
    if (byId(mine) && byId(theirs) && byId(base) && (mine.length || theirs.length)) {
      const m = (l) => new Map(l.map((x) => [x.id, x])), B = m(base), A = m(mine), T = m(theirs), out = new Map();
      new Set([...A.keys(), ...T.keys()]).forEach((id) => {
        const a = A.get(id), t = T.get(id), b = B.get(id);
        if (a && t) out.set(id, merge3(b || {}, a, t, hit, a.name || a.label || name));
        else if (!b) out.set(id, a || t);                                  // nuevo de uno de los dos
        else if (a ? !same(a, b) : !same(t, b)) out.set(id, a || t);       // uno lo borró y el otro lo cambió: se queda
      });
      const ids = (l) => l.map((x) => x.id), moved = !same(ids(base).filter((i) => A.has(i)), ids(mine).filter((i) => B.has(i)));
      const first = ids(moved ? mine : theirs), other = ids(moved ? theirs : mine), seq = first.filter((i) => out.has(i));
      other.forEach((id, i) => { if (!out.has(id) || seq.includes(id)) return; let k = i - 1; while (k >= 0 && !seq.includes(other[k])) k--; seq.splice(k < 0 ? 0 : seq.indexOf(other[k]) + 1, 0, id); });
      return seq.map((id) => out.get(id));
    }
    if (isObj(mine) && isObj(theirs)) {
      const b = isObj(base) ? base : {}, out = {};
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => { const v = merge3(b[k], mine[k], theirs[k], hit, name || mine.name || ''); if (v !== undefined) out[k] = v; });
      return out;
    }
    hit.push(name || 'los ajustes'); return mine;                          // los dos cambiaron lo mismo: queda lo último guardado
  }
  // pasa los datos al objeto que el panel ya tiene abierto, sin reemplazarlo (el formulario abierto sigue apuntando al mismo)
  function into(t, v) {
    if (byId(t) && byId(v)) { const old = new Map(t.map((x) => [x.id, x])); t.splice(0, t.length, ...v.map((x) => (old.has(x.id) ? into(old.get(x.id), x) : clone(x)))); return t; }
    if (isObj(t) && isObj(v)) { Object.keys(t).forEach((k) => { if (!(k in v) && k !== 'stock') delete t[k]; }); Object.keys(v).forEach((k) => { t[k] = into(t[k], v[k]); }); return t; }
    return same(t, v) ? t : isObj(v) || Array.isArray(v) ? clone(v) : v;
  }
  async function pushCatalog(cat, chk) {
    for (let i = 0; i < 6; i++) {
      const cur = chk(await sb.from('catalog').select('data,updated_at').eq('id', 1).maybeSingle()).data;
      if (!cur) { chk(await sb.from('catalog').upsert({ id: 1, data: JSON.parse(cat), updated_at: new Date().toISOString() })); snap.catalog = cat; return; }
      const base = JSON.parse(snap.catalog), mine = JSON.parse(cat), hit = [];
      // lo que la tienda completa sola al abrir (ajustes por defecto) no cuenta como cambio de otra persona
      const theirs = Object.assign({}, cur.data, { settings: Object.assign({}, clone(D.settings), cur.data.settings) }); delete theirs.settings.adminPin;
      if (!theirs.sedes) theirs.sedes = base.sedes;
      const alone = same(theirs, base), data = alone ? mine : merge3(base, mine, theirs, hit, '');
      const r = chk(await sb.from('catalog').update({ data, updated_at: new Date().toISOString() }).eq('id', 1).eq('updated_at', cur.updated_at).select('id'));
      if (!r.data || !r.data.length) continue;                              // alguien guardó justo ahora: se lee otra vez y se junta
      if (alone) { snap.catalog = cat; return; }
      const now = JSON.parse(JSON.stringify(catalogData(db)));              // por si seguiste editando mientras se guardaba
      const next = same(now, mine) ? data : merge3(mine, now, data, [], '');
      into(db.products, next.products); into(db.packs, next.packs); into(db.sedes, next.sedes); into(db.prizes, next.prizes);
      const pin = db.settings.adminPin; into(db.settings, next.settings); if (pin !== undefined) db.settings.adminPin = pin;
      db.products.forEach((p) => { if (!p.stock) p.stock = {}; });
      snap.catalog = JSON.stringify(data);
      const names = hit.filter((x, j) => hit.indexOf(x) === j);
      mergeListeners.forEach((fn) => fn(names));
      emit();
      if (!same(next, data)) queueSync();
      return;
    }
    throw new Error('hay otra persona guardando. Inténtalo otra vez.');
  }

  // enviar al servidor solo lo que cambió desde la última vez
  let syncing = Promise.resolve();
  function queueSync() { syncing = syncing.then(syncNow).catch(() => {}); return syncing; }
  async function syncNow() {
    if (!admin || !snap) return;
    const chk = (r) => { if (r.error) throw r.error; return r; };
    try {
      const cat = JSON.stringify(catalogData(db));
      if (cat !== snap.catalog) await pushCatalog(cat, chk);
      const sm = stockMap(db);
      const changed = Object.keys(sm).filter((k) => sm[k] !== snap.stock[k]).map((k) => { const [product_id, sede] = k.split('|'); return { product_id, sede, qty: sm[k] }; });
      if (changed.length) { chk(await sb.from('stock').upsert(changed)); changed.forEach((r) => { snap.stock[r.product_id + '|' + r.sede] = r.qty; }); }
      for (const t of TABLES) {
        const cur = {}; db[t].forEach((r) => { cur[r.id] = JSON.stringify(r); });
        const up = Object.keys(cur).filter((id) => cur[id] !== snap[t][id]);
        const del = Object.keys(snap[t]).filter((id) => !(id in cur));
        if (up.length) { chk(await sb.from(t).upsert(up.map((id) => ({ id, data: JSON.parse(cur[id]) })))); up.forEach((id) => { snap[t][id] = cur[id]; }); }
        if (del.length) { chk(await sb.from(t).delete().in('id', del)); del.forEach((id) => { delete snap[t][id]; }); }
      }
      writeCache();
    } catch (e) { fail('No se guardó en línea: ' + errMsg(e)); throw e; }
  }

  async function adminLoad(silent) {
    await syncing;
    const ok = await fetchCatalog();
    if (!ok) { db.orders = []; db.rewards = []; db.raffle = []; db.winners = []; db.customers = []; takeSnap(); admin = true; emit(); return; }
    const [orders, rewards, raffle, winners] = await Promise.all([
      fetchAll('orders', 'created_at'), fetchAll('rewards', 'created_at'), fetchAll('raffle', 'created_at'), fetchAll('winners', 'created_at')]);
    db.orders = orders.map((r) => r.data);
    db.rewards = rewards.map((r) => r.data);
    db.raffle = raffle.map((r) => r.data);
    db.winners = winners.map((r) => r.data);
    // fichas: si la tabla no existe todavía, el panel avisa que falta ejecutar 04_fidelidad.sql
    if (isOwner()) {
      try { db.customers = (await fetchAll('customers')).map((r) => Object.assign({}, r.data, { phone: r.phone })); needs04 = false; }
      catch (e) { db.customers = []; needs04 = /customers|schema cache|does not exist/i.test(errMsg(e)); }
    }
    admin = true;
    takeSnap();
    if (!silent || true) emit();
  }
  // nivel de acceso: 'dueno' (todo) o 'vendedor' (solo sus sedes). sedes vacío = todas
  let me = ONLINE ? { role: null, sedes: [], email: '' }
    : { role: sessionStorage.getItem('mqg_demo_role') || 'dueno', sedes: JSON.parse(sessionStorage.getItem('mqg_demo_sedes') || '[]'), email: '' };
  const isOwner = () => me.role === 'dueno';
  const canSede = (k) => isOwner() || !me.sedes.length || me.sedes.includes(k);
  async function adminCheck() {
    const { data, error } = await sb.rpc('my_role');
    if (error) throw error;
    if (!data || !data.role) return false;
    me = { role: data.role, sedes: data.sedes || [], email: data.email || '' };
    return true;
  }
  async function adminLogin(email, password) {
    if (!sb) throw new Error('No se pudo conectar con Supabase. Revisa js/config.js y tu internet.');
    const { error } = await sb.auth.signInWithPassword({ email: String(email).trim(), password });
    if (error) throw new Error(/Invalid login/i.test(error.message) ? 'Correo o contraseña incorrectos.' : errMsg(error));
    if (!(await adminCheck())) { await sb.auth.signOut(); throw new Error('Esta cuenta todavía no tiene acceso. Pídele al dueño que te agregue en Panel → Equipo.'); }
    await adminLoad();
  }

  // ---------- premios de la ruleta: control de entrega ----------
  const prizeText = (z) => (!z ? '' : z.type === 'gift' ? String(z.value || z.label) : z.type === 'pct' ? z.value + '% de descuento' : z.type === 'amt' ? money(Number(z.value) || 0) + ' de descuento' : z.type === 'ship' ? 'Delivery gratis' : String(z.label || ''));
  // espera: nadie lo usó · pedido: va en un pedido que aún no se paga · entregado · anulado
  function rewardState(r) {
    if (r.status === 'pendiente') return 'espera';
    if (r.status === 'anulado') return 'anulado';
    if (!r.redeemedOrder || r.redeemedOrder === 'tienda') return 'entregado';
    const o = db.orders.find((x) => x.id === r.redeemedOrder);
    return o && o.status !== 'entregado' && o.status !== 'cancelado' ? 'pedido' : 'entregado';
  }

  // ---------- trabajo de tienda (dueño y vendedor) ----------
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  // cuenta de una venta en tienda. items: [{kind:'product'|'pack', id, qty} | {kind:'manual', name, price, qty}]
  // o: { sede, smart (usar el descuento por juntar), card ({pos, pct, label}), reward }
  function storeQuote(items, o) {
    const manual = items.filter((x) => x.kind === 'manual'), cart = items.filter((x) => x.kind !== 'manual');
    const q = quote(cart, { sede: o.sede, mode: 'recojo', store: true, noSmart: !o.smart });
    const lines = q.lines.concat(manual.map((x) => ({ kind: 'manual', id: '', name: x.name, detail: '', qty: x.qty, unit: r2(x.price), regular: r2(x.price) })));
    const more = manual.reduce((s, x) => s + r2(x.price) * x.qty, 0), subtotal = r2(q.subtotal + more), off = q.smart.off;
    const discounts = q.discounts.map((d) => ({ label: d.label, amount: d.amount })), gifts = q.gifts.map((g) => g.label);
    if (o.card && subtotal >= stampMin()) discounts.push({ label: 'Tarjeta MQG · ' + o.card.label + ' −' + o.card.pct + '%', amount: r2((subtotal - off) * o.card.pct / 100) });
    if (o.reward && subtotal > 0) {
      const z = o.reward.prize;
      if (z.type === 'pct') discounts.push({ label: 'Premio ruleta −' + z.value + '%', amount: r2(subtotal * z.value / 100) });
      else if (z.type === 'amt') discounts.push({ label: 'Premio ruleta −' + money(Number(z.value) || 0), amount: Math.min(Number(z.value) || 0, subtotal) });
      else gifts.push(prizeText(z) + ' (premio ruleta)');
    }
    const disc = r2(Math.min(subtotal, discounts.reduce((s, d) => s + d.amount, 0)));
    return { lines, regular: r2(q.regular + more), subtotal, discounts, gifts, disc, total: r2(subtotal - disc) };
  }
  async function storeSale(p) {
    if (!canSede(p.sede)) throw new Error('No puedes registrar ventas en esa sede');
    if (String(p.dni || '').trim() && !validDni(p.dni)) throw new Error('El DNI debe tener 8 números');
    const items = p.items || [], sq = storeQuote(items, p), total = r2(p.total);
    const adj = r2(total - sq.total);
    if (adj) sq.discounts.push({ label: 'Ajuste en tienda ' + (adj < 0 ? '−' : '+') + money(Math.abs(adj)), amount: -adj });
    if (!ONLINE) {
      const dniCard = validDni(p.dni) ? normDni(p.dni) : dniOf(p.phone), free = stockFree();
      const rw = p.reward ? db.rewards.find((r) => r.id === p.reward.id) : null;
      if (p.reward && (!rw || rw.status !== 'pendiente' || !phonesOf(p.phone, dniCard).has(rw.phone))) throw new Error('Ese premio ya se entregó o no es de este cliente');
      const need = {}; sq.lines.forEach((l) => { if (l.kind !== 'manual') itemIds(l).forEach((id) => { need[id] = (need[id] || 0) + l.qty; }); });
      if (!free) Object.keys(need).forEach((id) => { if (stockOf(product(id), p.sede) < need[id]) throw new Error('Sin stock suficiente de ' + product(id).name + ' en ' + db.sedes[p.sede].name); });
      const order = {
        id: 'MQG-' + Math.random().toString(36).slice(2, 7).toUpperCase(), date: new Date().toISOString(), channel: 'tienda', source: 'tienda',
        customer: Object.assign({ name: String(p.name).trim(), phone: normPhone(p.phone) }, dniCard ? { dni: dniCard } : {}), sede: p.sede, mode: 'tienda', address: '', payment: p.payment, notes: String(p.detail || '').trim(),
        items: sq.lines.map((l) => Object.assign({ kind: l.kind, id: l.id, name: l.name, detail: l.detail || '', qty: l.qty, unit: l.unit, regular: l.regular }, l.kind === 'manual' ? {} : { items: itemIds(l).slice() })),
        gifts: sq.gifts, discounts: sq.discounts, regular: sq.regular, subtotal: sq.subtotal, disc: r2(sq.subtotal - total), deliveryFee: 0, total, savings: r2(sq.regular - total),
        status: 'entregado', spinUsed: false, rewardUsed: rw ? rw.id : null, purchaseNumber: purchases(p.phone, dniCard) + 1, stamp: r2(sq.subtotal + Math.min(0, adj)) >= stampMin()
      };
      if (free) order.stockFree = true;
      else Object.keys(need).forEach((id) => { product(id).stock[p.sede] = stockOf(product(id), p.sede) - need[id]; });
      if (rw) Object.assign(rw, { status: 'canjeado', redeemedOrder: order.id, redeemedAt: order.date, redeemedSede: p.sede });
      if (validDni(p.dni) && !dniOf(p.phone)) putProfile(Object.assign({}, profile(p.phone), { phone: order.customer.phone, dni: normDni(p.dni) }));
      db.orders.unshift(order); save();
      return Object.assign({}, order, { stamps: stamps(p.phone, dniCard) });
    }
    await syncing;
    const body = { name: p.name, phone: p.phone, sede: p.sede, total: String(total), payment: p.payment, detail: p.detail || '', dni: p.dni || '' };
    if (has14()) Object.assign(body, {
      items: items.map((x) => (x.kind === 'manual' ? { kind: 'manual', name: x.name, price: r2(x.price), qty: x.qty } : { kind: x.kind, id: x.id, qty: x.qty })),
      discounts: sq.discounts, gifts: sq.gifts, reward: p.reward ? p.reward.id : ''
    });
    else body.detail = [sq.lines.map((l) => l.qty + '× ' + l.name).join(', '), body.detail].filter(Boolean).join(' · ').slice(0, 200);
    const { data, error } = await sb.rpc('store_sale', { p: body });
    if (error) throw new Error(errMsg(error));
    const n = data.stamps; delete data.stamps;
    db.orders.unshift(data); if (snap) snap.orders[data.id] = JSON.stringify(data);
    const rw = data.rewardUsed && db.rewards.find((r) => r.id === data.rewardUsed);
    if (rw) { Object.assign(rw, { status: 'canjeado', redeemedOrder: data.id, redeemedAt: data.date, redeemedSede: data.sede, redeemedBy: data.createdBy }); if (snap) snap.rewards[rw.id] = JSON.stringify(rw); }
    emit();
    if (has14() && !data.stockFree) refreshStock();
    return Object.assign({}, data, { stamps: n });
  }
  // por celular o por DNI (8 números)
  async function staffCustomer(phone) {
    let ph = normPhone(phone);
    if (!ONLINE) {
      let dni = '';
      if (/^\d{8}$/.test(ph)) {
        dni = ph;
        const c = db.customers.find((x) => normDni(x.dni) === dni), o = db.orders.find((x) => x.customer.dni === dni);
        ph = c ? c.phone : o ? o.customer.phone : '';
        if (!ph) throw new Error('No hay compras con el DNI ' + dni);
      } else { const o = db.orders.find((x) => x.customer.phone === ph && x.customer.dni); dni = dniOf(ph) || (o ? o.customer.dni : ''); }
      const set = phonesOf(ph, dni), mine = db.orders.filter((o) => set.has(o.customer.phone)), p = profile(ph);
      return { phone: ph, dni, phones: [...set], name: p.name || (mine[0] ? mine[0].customer.name : ''), purchases: purchases(ph, dni), stamps: stamps(ph, dni), loyaltyOpen: loyaltyOpen(ph, dni),
        rewards: db.rewards.filter((r) => set.has(r.phone) && r.status === 'pendiente').slice().reverse(), profile: p,
        history: mine.filter((o) => canSede(o.sede)).slice(0, 20).map((o) => ({ id: o.id, date: o.date, sede: o.sede, status: o.status, total: o.total, stamp: o.stamp, phone: o.customer.phone, spinUsed: !!o.spinUsed, items: o.items.map((i) => i.qty + '× ' + i.name) })) };
    }
    const { data, error } = await sb.rpc('staff_customer', { p_phone: ph });
    if (error) throw new Error(errMsg(error));
    return Object.assign({ stamps: data.purchases, loyaltyOpen: false, profile: {}, history: [] }, data);
  }
  // guardar la ficha: solo cambia los campos que se envían
  async function saveCustomer(p) {
    const ph = normPhone(p.phone);
    let res;
    if (!ONLINE) {
      const c = Object.assign({}, p); if (c.contacted) { delete c.contacted; c.contactedAt = new Date().toISOString(); }
      res = putProfile(Object.assign({}, profile(ph), c, { phone: ph })); save();
      return res;
    }
    const { data, error } = await sb.rpc('staff_save_customer', { p: Object.assign({}, p, { phone: ph }) });
    if (error) throw new Error(/schema cache|does not exist/i.test(errMsg(error)) ? 'Falta ejecutar 04_fidelidad.sql en Supabase.' : errMsg(error));
    res = isOwner() ? putProfile(data) : data;
    emit();
    return res;
  }
  // pasar compras, sellos, premios y ficha a otro celular (solo dueño)
  async function moveCustomer(from, to) {
    const f = normPhone(from), t = normPhone(to);
    if (!validPhone(t)) throw new Error('Celular inválido');
    if (f === t) throw new Error('Es el mismo número');
    if (!ONLINE) {
      let n = 0;
      db.orders.forEach((o) => { if (o.customer.phone === f) { o.customer.phone = t; o.phoneBefore = f; n++; } });
      db.rewards.forEach((r) => { if (r.phone === f) { r.phone = t; r.phoneBefore = f; } });
      const a = profile(f), b = profile(t), m = Object.assign({}, a);
      Object.keys(b).forEach((k) => { if (b[k] !== '' && b[k] != null) m[k] = b[k]; });
      db.customers = db.customers.filter((c) => c.phone !== f);
      putProfile(Object.assign(m, { phone: t, movedFrom: (a.movedFrom || []).concat(f) })); save();
      return { orders: n, stamps: stamps(t) };
    }
    await syncing;
    const { data, error } = await sb.rpc('staff_move_customer', { p_from: f, p_to: t });
    if (error) throw new Error(/schema cache|does not exist/i.test(errMsg(error)) ? 'Falta ejecutar 04_fidelidad.sql en Supabase.' : errMsg(error));
    await adminLoad(true);
    return data;
  }
  // reiniciar clientes (solo dueño): deja en 0 clientes, compras, sellos y premios. Se guarda una copia para deshacerlo.
  const RESET_KEY = 'mqg_reset_copy';
  async function resetCustomers(word) {
    if (!ONLINE) {
      if (word !== 'REINICIAR') throw new Error('Escribe REINICIAR para confirmar');
      localStorage.setItem(RESET_KEY, JSON.stringify({ date: new Date().toISOString(), orders: db.orders, rewards: db.rewards, customers: db.customers }));
      const n = { orders: db.orders.length }; db.orders = []; db.rewards = []; db.customers = []; save(); return n;
    }
    await syncing;
    const { data, error } = await sb.rpc('admin_reset_customers', { p_confirm: word });
    if (error) throw new Error(errMsg(error));
    await adminLoad(true);
    return data;
  }
  async function lastReset() {
    if (!ONLINE) { const c = JSON.parse(localStorage.getItem(RESET_KEY) || 'null'); return c ? { date: c.date, orders: c.orders.length } : null; }
    const { data, error } = await sb.rpc('admin_last_reset');
    if (error) throw new Error(errMsg(error));
    return data;
  }
  async function undoReset() {
    if (!ONLINE) {
      const c = JSON.parse(localStorage.getItem(RESET_KEY) || 'null'); if (!c) throw new Error('No hay ningún reinicio para deshacer');
      const add = (cur, old, k) => cur.concat(old.filter((x) => !cur.some((y) => y[k] === x[k])));
      db.orders = add(db.orders, c.orders, 'id'); db.rewards = add(db.rewards, c.rewards, 'id'); db.customers = add(db.customers, c.customers, 'phone');
      localStorage.removeItem(RESET_KEY); save(); return { orders: c.orders.length };
    }
    await syncing;
    const { data, error } = await sb.rpc('admin_undo_reset');
    if (error) throw new Error(errMsg(error));
    await adminLoad(true);
    return data;
  }
  // to: 'entregado' (dueño o vendedor) o 'espera' (solo el dueño, para corregir un error)
  async function setReward(id, to, sede) {
    const local = db.rewards.find((r) => r.id === id);
    if (!ONLINE) {
      if (to === 'entregado') {
        if (!local || local.status !== 'pendiente') throw new Error('Ese premio ya fue entregado o no existe');
        Object.assign(local, { status: 'canjeado', redeemedAt: new Date().toISOString(), redeemedOrder: 'tienda', redeemedSede: sede || '' });
      } else {
        if (!isOwner()) throw new Error('Solo el dueño puede devolver un premio a espera');
        if (!local || local.status === 'pendiente') throw new Error('Ese premio ya está en espera');
        local.status = 'pendiente'; ['redeemedAt', 'redeemedOrder', 'redeemedSede', 'redeemedBy', 'voidedAt'].forEach((k) => delete local[k]);
      }
      save(); return local;
    }
    await syncing;
    if (to !== 'entregado' && !has14()) throw new Error('Falta ejecutar el archivo 14 en Supabase');
    const { data, error } = has14() ? await sb.rpc('staff_reward_set', { p_id: id, p_status: to, p_sede: sede || '' }) : await sb.rpc('staff_redeem', { p_id: id });
    if (error) throw new Error(errMsg(error));
    if (local) { Object.keys(local).forEach((k) => delete local[k]); Object.assign(local, data); if (snap) snap.rewards[id] = JSON.stringify(local); }
    emit();
    return data;
  }

  // ---------- equipo (solo dueño, en línea) ----------
  async function teamCall(fn, args) {
    if (!ONLINE) throw new Error('El equipo se administra cuando la tienda está en línea (Supabase).');
    const { data, error } = await sb.rpc(fn, args || {});
    if (error) throw new Error(errMsg(error));
    return data;
  }
  const teamList = () => teamCall('team_list');
  const teamSet = (email, role, sedes) => teamCall('team_set', { p_email: email, p_role: role, p_sedes: sedes });
  const teamRemove = (userId) => teamCall('team_remove', { p_user: userId });
  async function adminResume() {
    if (!sb) return false;
    const { data } = await sb.auth.getSession();
    if (!data.session) return false;
    try { if (!(await adminCheck())) return false; await adminLoad(); return true; } catch (e) { return false; }
  }
  // ---------- recuperar contraseña ----------
  // el enlace del correo vuelve a esta página con #...type=recovery (o #error=... si venció)
  const hash0 = location.hash || '';
  let recovery = /type=recovery/.test(hash0);
  const recoveryError = /error_code=otp_expired|error=access_denied/.test(hash0) ? 'El enlace del correo ya venció o ya se usó. Pide uno nuevo.' : '';
  const recoveryWaiters = [];
  if (sb) sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recovery = true; recoveryWaiters.splice(0).forEach((fn) => fn()); } });
  function onRecovery(fn) { if (recovery) fn(); else recoveryWaiters.push(fn); }
  async function sendReset(email) {
    if (!sb) throw new Error('No se pudo conectar con Supabase.');
    const { error } = await sb.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: location.origin + location.pathname });
    if (error) throw new Error(/rate limit/i.test(error.message) ? 'Ya se enviaron varios correos. Espera una hora e inténtalo otra vez.' : errMsg(error));
  }
  async function setPassword(pw) {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('El enlace ya venció. Vuelve a pedir el correo.');
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) throw new Error(/different from the old/i.test(error.message) ? 'Debe ser distinta a la anterior.' : /least/i.test(error.message) ? 'Debe tener al menos 8 caracteres.' : errMsg(error));
    recovery = false; history.replaceState(null, '', location.pathname);
    if (!(await adminCheck())) { await sb.auth.signOut(); throw new Error('Contraseña cambiada, pero esta cuenta todavía no tiene acceso al panel.'); }
    await adminLoad();
  }
  async function adminLogout() { admin = false; if (sb) await sb.auth.signOut(); }
  async function seedCatalog() {
    const d = fresh();
    const r1 = await sb.from('catalog').upsert({ id: 1, data: catalogData(d), updated_at: new Date().toISOString() });
    if (r1.error) throw new Error(errMsg(r1.error));
    const r2 = await sb.from('stock').upsert(stockRows(d));
    if (r2.error) throw new Error(errMsg(r2.error));
    await adminLoad();
  }
  async function uploadImage(dataURL, prefix) {
    if (!ONLINE) return dataURL;
    const blob = await (await fetch(dataURL)).blob();
    const name = (prefix || 'img') + '-' + Date.now().toString(36) + '.jpg';
    const { error } = await sb.storage.from('imagenes').upload(name, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error('No se pudo subir la imagen: ' + errMsg(error));
    return sb.storage.from('imagenes').getPublicUrl(name).data.publicUrl;
  }

  // arranque en línea: muestra lo guardado y luego trae lo último del servidor
  const ready = !ONLINE ? Promise.resolve() : (!sb ? Promise.resolve() : fetchCatalog().then(() => emit()).catch((e) => { status = 'error'; console.error(e); emit(); }));

  window.MQG = {
    get db() { return db; },
    get online() { return ONLINE; },
    get isAdmin() { return admin; },
    status: () => status,
    ready,
    CATS: D.CATS,
    save, onChange: (fn) => listeners.push(fn), onError: (fn) => errListeners.push(fn), onMerge: (fn) => mergeListeners.push(fn),
    reset() { if (ONLINE) return; db = fresh(); save(); },
    replace(newDb) { if (ONLINE) return; db = Object.assign(fresh(), newDb); save(); },
    money, normPhone, validPhone, uid, normDni, validDni, has05, has06, has12, has13, has14, has15, cash, sumBy, soldItems, dayPE, paidAt, paidBy, get needs15() { return ONLINE && admin && status === 'ready' && !!db.settings.v14 && !db.settings.v15; }, validKey, isDniKey, prizeText, rewardState, storeQuote, setReward, smartOf, get needs14() { return ONLINE && admin && status === 'ready' && !!db.settings.v13 && !db.settings.v14; }, todayPE, packWhen, packLive, get needs13() { return ONLINE && admin && status === 'ready' && !!db.settings.v12 && !db.settings.v13; }, SMART, resetCustomers, lastReset, undoReset, smartCfg, smartHint, comboPrice, get needs12() { return ONLINE && admin && status === 'ready' && !!db.settings.v11 && !db.settings.v12; }, get needs05() { return ONLINE && admin && status === 'ready' && !db.settings.v05; }, get needs06() { return ONLINE && admin && status === 'ready' && !!db.settings.v05 && !db.settings.v06; }, get needs11() { return ONLINE && admin && status === 'ready' && !!db.settings.v06 && !db.settings.v11; },
    product, pack, unitPrice, firstPrice, packRegular, packShown, igOf, stockOf, availOf, stockFree, has11, packStock, comboCfg, comboOf, itemIds, lineStock, phonesOf,
    purchases, stamps, openStamps, stampMin, loyaltyAt, loyaltyFor, loyaltyOpen, profile, saveCustomer, moveCustomer, rewardsOf, get needs04() { return needs04; }, pendingRewards, ordersOf, customers, loadCustomer, customerLoaded,
    quote, placeOrder, setOrderStatus,
    spinCheck, spin, raffleJoin,
    adminLogin, adminResume, adminLogout, sendReset, setPassword, onRecovery, recoveryError, get recovery() { return recovery; }, adminLoad, seedCatalog, uploadImage, refreshStock,
    get me() { return me; }, isOwner, canSede,
    storeSale, staffCustomer, teamList, teamSet, teamRemove,
    flush: () => syncing, sedes: SEDES
  };
})();
