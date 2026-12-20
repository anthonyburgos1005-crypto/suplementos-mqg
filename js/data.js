/* Suplementos MQG — datos iniciales.
   Todo esto se puede editar luego desde el Panel (admin.html).
   Los precios regulares salen de las fotos del catálogo. */
window.MQG_DEFAULTS = (function () {
  const CATS = [
    { id: 'aisladas',    name: 'Proteínas aisladas',   short: 'Aisladas',   icon: '◆' },
    { id: 'whey',        name: 'Proteínas Whey',       short: 'Whey',       icon: '●' },
    { id: 'ganadores',   name: 'Ganadores de peso',    short: 'Ganadores',  icon: '▲' },
    { id: 'creatinas',   name: 'Creatinas',            short: 'Creatinas',  icon: '■' },
    { id: 'aminoacidos', name: 'Aminoácidos',          short: 'Aminos',     icon: '✚' },
    { id: 'quemadores',  name: 'Quemadores de grasa',  short: 'Quemadores', icon: '✦' },
    { id: 'preentrenos', name: 'Preentrenos',          short: 'Pre',        icon: 'ϟ' },
    { id: 'salud',       name: 'Salud y bienestar',    short: 'Salud',      icon: '✿' },
    { id: 'snacks',      name: 'Accesorios y snacks proteicos', short: 'Snacks', icon: '✧' }
  ];

  // [foto, nombre, marca, categoría, detalle, precio regular]
  const RAW = [
    // Proteínas aisladas
    ['p05', '100% Soy Pro Isolate', 'Universe Nutrition', 'aisladas', '1.5 kg · Vainilla', 79],
    ['p07', 'ISO-XP 100% Whey Isolate', 'Applied Nutrition', 'aisladas', '1 kg · Choco Peanut', 290],
    ['p08', 'ISO-XP 100% Whey Isolate', 'Applied Nutrition', 'aisladas', 'Tarro · Strawberry', 490],
    ['p64', 'Soja Complex', 'Universe Nutrition', 'aisladas', '1.5 kg · Chocolate', 74],
    ['p65', 'Beef-XP Hydrolysed Beef Protein', 'Applied Nutrition', 'aisladas', '1.8 kg · Blackcurrant', 289],
    ['p67', 'ISO Gold Whey', 'LevelPro', 'aisladas', '5.5 lb · Vanilla Cream', 335],
    ['p68', 'One Whey Isolate', 'Innovate Nutrition', 'aisladas', '1.1 kg · Chocolate', 134],
    ['p69', 'ISO Gold Whey', 'LevelPro', 'aisladas', '2.43 lb · Chocolate Milkshake', 165],
    ['p70', 'Carnivor Beef Protein Isolate', 'MuscleMeds', 'aisladas', 'Chocolate', 299],
    ['p71', 'ISO Whey 90', 'Universe Nutrition', 'aisladas', '1.1 kg · 37 serv. · Chocolate', 134],
    ['p73', 'ISO Pro Whey', 'ADN', 'aisladas', 'Vainilla', 134],
    ['p84', 'ISO Whey 90', 'Universe Nutrition', 'aisladas', '5 kg · 167 serv. · Vainilla', 414],
    ['p85', 'Levro ISO Whey', 'Kevin Levrone', 'aisladas', '2 kg', 329],
    ['p98', 'ISO Whey 90', 'Universe Nutrition', 'aisladas', '3 kg · 100 serv. · Vainilla', 274],
    // Proteínas Whey
    ['p02', 'Nitro Whey', 'Universe Nutrition', 'whey', '3 kg · 100 serv. · Vainilla', 184],
    ['p31', 'Whey Pro', 'Universe Nutrition', 'whey', '3 kg · 37 serv.', 129],
    ['p58', 'Whey Gold Pro', 'LevelPro', 'whey', '5.5 lb · Vanilla Cream', 229],
    ['p60', 'Whey Pro', 'Universe Nutrition', 'whey', '1.1 kg · 14 serv. · Vainilla', 69],
    ['p61', 'One Whey Pro', 'Innovate Nutrition', 'whey', '1.1 kg · Cookies', 104],
    ['p62', 'Whey Gold Pro', 'LevelPro', 'whey', '2.43 lb · Chocolate', 145],
    ['p63', 'Nitro Whey', 'Universe Nutrition', 'whey', '1.1 kg · Vainilla', 104],
    ['p66', '100% Whey Pro', 'ADN', 'whey', 'Chocolate', 104],
    ['p74', 'Whey Pro', 'Universe Nutrition', 'whey', '5 kg · 63 serv. · Chocolate', 179],
    ['p77', 'Nitro Whey', 'Universe Nutrition', 'whey', '5 kg · 167 serv. · Vainilla', 284],
    ['p94', 'Syntha-6', 'BSN', 'whey', '5 lb · Vanilla Ice Cream', 299],
    ['p97', 'Prostar 100% Whey', 'Ultimate Nutrition', 'whey', 'Vanilla Crème', 199],
    // Ganadores de peso
    ['p18', 'Serious Mass', 'Optimum Nutrition', 'ganadores', '6 lb · Chocolate', 209],
    ['p23', 'Mass Pro', 'LevelPro', 'ganadores', '10 lb · Chocolate', 199],
    ['p26', 'Mass Pro', 'LevelPro', 'ganadores', '15 lb · Vanilla Cream', 249],
    ['p24', 'Mutant Mass', 'Mutant', 'ganadores', '15 lb · Triple Chocolate', 369],
    ['p25', 'Mutant Mass', 'Mutant', 'ganadores', '5 lb · Vanilla Ice Cream', 185],
    ['p50', 'BigM', 'Universe Nutrition', 'ganadores', '5 kg · 49 serv. · Vainilla', 164],
    ['p51', 'BigM', 'Universe Nutrition', 'ganadores', '3 kg · 29 serv. · Chocolate', 114],
    ['p55', 'BigM', 'Universe Nutrition', 'ganadores', '1 kg · 19 serv. · Vainilla', 94],
    ['p52', 'Carnivor Mass', 'MuscleMeds', 'ganadores', 'Chocolate Fudge', 289],
    ['p54', 'Pro Mass XL', 'ADN', 'ganadores', 'Chocolate', 94],
    ['p59', 'One Mass', 'ADN', 'ganadores', '2 kg · Chocolate', 94],
    ['p27', 'Rice Cream Muscle', 'Bluehealth Nutrition', 'ganadores', 'Bolsa grande · Cookies', 125],
    ['p28', 'Rice Cream Muscle', 'Bluehealth Nutrition', 'ganadores', '1.2 kg · Vainilla', 85],
    ['p56', 'Pure Rice Cream', 'Universe Nutrition', 'ganadores', '2.5 kg · Manzana', 125],
    ['p57', 'Pure Rice Cream', 'Universe Nutrition', 'ganadores', '1.2 kg · Chocolate', 84],
    // Creatinas
    ['p01', 'Crea One Creatine Monohydrate', 'Innovate Nutrition', 'creatinas', '500 g', 110],
    ['p03', 'Creatine Monohydrate Essentials', 'Dragon Pharma', 'creatinas', '300 g · 60 serv.', 115],
    ['p06', '100% Creatine', 'ADN', 'creatinas', 'Sin sabor', 120],
    ['p13', 'Creatine XS', 'Ronnie Coleman', 'creatinas', '120 serv.', 99],
    ['p14', 'CreaKong', 'CreaKong', 'creatinas', '1 kg', 210],
    ['p16', 'The Creatine', 'DY Nutrition', 'creatinas', '300 g', 99],
    ['p17', 'Creatine Monohydrate', 'Dragon Pharma', 'creatinas', '1 kg', 235],
    ['p19', 'Creatine Essential Series', 'Evogen', 'creatinas', '300 g · 60 serv.', 120],
    ['p20', 'Supreme 100% Creatine', 'SN', 'creatinas', '250 g', 85],
    ['p21', 'Creatine Micronized', 'Applied Nutrition', 'creatinas', '150 g · Bolsa', 69],
    ['p22', 'Impact Creatine', 'MyProtein', 'creatinas', 'Bolsa XL', 135],
    ['p39', 'Creatine Micronized', 'LevelPro', 'creatinas', '100 serv.', 85],
    ['p40', '100% Creatine', 'Universe Nutrition', 'creatinas', '150 g', 65],
    ['p41', 'Impact Creatine', 'MyProtein', 'creatinas', 'Bolsa', 99],
    ['p43', 'Creatine Monohydrate', 'Ultimate Nutrition', 'creatinas', '1000 g', 235],
    ['p44', 'Creatine Monohydrate', 'Ultimate Nutrition', 'creatinas', '300 g', 115],
    ['p45', 'Creatine Monohydrate', 'Ultimate Nutrition', 'creatinas', '120 g', 69],
    ['p46', 'Creatine Monohydrate', 'Insane Labz', 'creatinas', '60 serv.', 115],
    ['p47', 'Creatine', 'Reboot Nutrition', 'creatinas', '300 g · 60 serv.', 115],
    ['p48', 'Micronized Creatine', 'Optimum Nutrition', 'creatinas', '300 g', 140],
    ['p49', 'Creatine Micronized', 'Applied Nutrition', 'creatinas', '250 g', 95],
    ['p53', 'Creatine Micronized', 'Applied Nutrition', 'creatinas', '500 g', 139],
    ['p78', 'Supreme 100% Creatine', 'SN', 'creatinas', '500 g', 125],
    ['p79', 'Creatine Micronized', 'LevelPro', 'creatinas', '200 serv.', 125],
    ['p80', 'Creatine Monohydrate (Creapure)', 'Dymatize', 'creatinas', 'Sin sabor', 140],
    ['p82', 'Creatine Micronized', 'Applied Nutrition', 'creatinas', '1 kg · 200 serv.', 199],
    ['p96', '100% Creatine', 'Universe Nutrition', 'creatinas', '300 g', 120],
    ['p99', 'Creatine Monohydrate', 'Nutrex', 'creatinas', '300 g · 60 serv.', 110],
    ['p100', 'Creatine', 'BPI Sports', 'creatinas', 'Monohidratada', 99],
    // Aminoácidos
    ['p10', 'EAA Xpress', 'Scitec Nutrition', 'aminoacidos', 'Peach Ice Tea', 129],
    ['p12', 'Citrulline Malate', 'Primaforce', 'aminoacidos', '200 g', 99],
    ['p15', 'Amino BCAA + EAA', 'Reborn', 'aminoacidos', '50 serv. · Pineapple Orange', 110],
    ['p32', 'Pro BCAA 6000 + Glutamina', 'Universe Nutrition', 'aminoacidos', 'Tarro grande · Naranja', 149],
    ['p34', 'BCAA 8.0', 'LevelPro', 'aminoacidos', '60 serv. · Fruit Punch', 120],
    ['p37', 'Beta-Alanine', 'Primaforce', 'aminoacidos', '200 g', 99],
    ['p72', 'Pro BCAA 6000', 'Universe Nutrition', 'aminoacidos', '500 g · Fruit Punch', 99],
    // Quemadores
    ['p33', 'X-B Bebida con L-Carnitina', 'Universe Nutrition', 'quemadores', 'Pack x5 · 135 ml · Piña', 29],
    ['p75', 'Lipo-6 Black Ultra Concentrate', 'Nutrex', 'quemadores', '60 caps', 139],
    ['p86', 'Lipodrene Hardcore', 'Hi-Tech Pharmaceuticals', 'quemadores', '90 tabs', 189],
    ['p87', 'Black Spider 25', 'Cloma Pharma', 'quemadores', '100 caps', 180],
    ['p88', 'Lipo-6 Hardcore', 'Nutrex', 'quemadores', '60 caps', 159],
    // Preentrenos
    ['p35', 'One Pre NOX', 'Innovate Nutrition', 'preentrenos', '500 g · 50 serv.', 89],
    ['p36', 'NOX-UP Intenze', 'Universe Nutrition', 'preentrenos', '500 g · Fruit Punch', 89],
    ['p83', 'NOX-UP Intenze', 'Universe Nutrition', 'preentrenos', '1 kg · Fruit Punch', 135],
    ['p38', 'Psychotic', 'Insane Labz', 'preentrenos', '35 serv. · Strawberry Lemonade', 175],
    ['p89', 'Psychotic SAW', 'Insane Labz', 'preentrenos', 'Watermelon', 189],
    ['p42', 'EVP AQ', 'Evogen', 'preentrenos', '473 ml · Juicy Grape', 169],
    ['p76', 'Joker Extreme Pre-Workout', '', 'preentrenos', '300 g · Mango', 175],
    ['p92', 'Maniac Extreme Pre-Workout', '', 'preentrenos', '300 g · Watermelon', 175],
    ['p93', 'ABE All Black Everything', 'Applied Nutrition', 'preentrenos', '30 serv.', 150],
    // Salud y bienestar
    ['p04', 'Omega-3 Fish Oil', 'Universe Nutrition', 'salud', '1000 mg · 60 softgels', 100],
    ['p09', 'Omega 3', 'Ultimate Nutrition', 'salud', '1000 mg · 90 softgels', 110],
    ['p81', 'Triple Omega 3', 'Herbalmax', 'salud', '1400 mg · 100 softgels', 99],
    ['p29', 'Collagen Pro', 'Universe Nutrition', 'salud', 'Colágeno hidrolizado · Fruit Punch', 99],
    ['p30', 'Multi Pro', 'LevelPro', 'salud', 'Multivitamínico · 90 tabs', 99],
    ['p90', 'Testrol Original', 'GAT Sport', 'salud', '60 tabs', 160],
    ['p91', 'Tribulus', 'GAT Sport', 'salud', '90 caps', 130],
    ['p95', 'Mens Multi + Test', 'GAT Sport', 'salud', '60 tabs', 140],
    // Accesorios y snacks
    ['p11a', 'Warrior Raw Protein Flapjack', 'Warrior', 'snacks', 'Red Velvet · por unidad', 12],
    ['p11b', 'Warrior Crunch', 'Warrior', 'snacks', 'Cookie Dough · por unidad', 15],
    ['p11c', 'Protein Brownie', 'MyProtein', 'snacks', 'White Choc Chip · por unidad', 15]
  ];

  // Promos y regalos de ejemplo (editables en el panel)
  // precio rebajado por producto (vacío: se vende al precio regular de la foto)
  const PROMO = {};
  const GIFT = {
    p24: 'Shaker MQG', p26: 'Shaker MQG', p58: 'Shaker MQG', p67: 'Shaker MQG', p84: 'Shaker MQG',
    p85: 'Shaker MQG', p94: 'Shaker MQG', p08: 'Shaker MQG', p17: 'Barra Warrior Crunch',
    p43: 'Barra Warrior Crunch', p82: 'Barra Warrior Crunch', p77: 'Shaker MQG'
  };
  const TOP = ['p63', 'p96', 'p68', 'p58', 'p26', 'p75', 'p93', 'p48', 'p18', 'p04'];

  // stock de ejemplo por sede (determinístico)
  function seedStock(i, k) { const n = (i * 37 + k * 11) % 13; return n === 0 ? 0 : n; }

  const products = RAW.map((r, i) => ({
    id: r[0],
    img: 'img/productos/' + r[0] + '.jpg',
    thumb: 'img/productos/t/' + r[0] + '.jpg',
    name: r[1], brand: r[2], cat: r[3], detail: r[4], price: r[5],
    promo: PROMO[r[0]] || null,
    gift: GIFT[r[0]] || '',
    top: TOP.includes(r[0]),
    active: true,
    stock: { moquegua: seedStock(i, 1), ilo: seedStock(i, 2) }
  }));

  // promos del catálogo exclusivo de diciembre 2026. regular: precio regular del flyer (incluye el valor del regalo).
  // extras: lo que trae el pack y no se descuenta del stock. image: el flyer de la promo.
  const G = 'Shaker MQG + 2 botellas X-B (135 mL) + Straps UN USA o Porta proteína';
  const packs = [
    { id: 'pk-d02', name: 'Pack Volumen', tagline: 'Aumenta tu masa muscular', items: ['p60','p21','p15'], regular: 274, price: 239, gift: G, image: 'img/promos/d02.jpg', active: true },
    { id: 'pk-d03', name: 'Pack Fuerza y Recuperación', tagline: 'Rendimiento + recuperación muscular', items: ['p46','p61'], regular: 240, price: 200, gift: G, image: 'img/promos/d03.jpg', active: true },
    { id: 'pk-d04', name: 'Pack Volumen', tagline: 'Fuerza y ganancia muscular', items: ['p13','p51'], regular: 235, price: 199, gift: G, image: 'img/promos/d04.jpg', active: true },
    { id: 'pk-d05', name: 'Pack Volumen', tagline: 'Ganancia muscular + fuerza', items: ['p24','p17'], regular: 625, price: 589, gift: G, image: 'img/promos/d05.jpg', active: true },
    { id: 'pk-d06', name: 'Pack Volumen y Recuperación', tagline: 'Masa + recuperación + fuerza', items: ['p23','p34','p39'], regular: 425, price: 389, gift: G, image: 'img/promos/d06.jpg', active: true },
    { id: 'pk-d07', name: 'Pack Volumen y Fuerza', tagline: 'Masa + fuerza + rendimiento', items: ['p26','p79'], regular: 395, price: 359, gift: G, image: 'img/promos/d07.jpg', active: true },
    { id: 'pk-d08', name: 'Pack Masa y Creatina', tagline: 'Crecimiento + fuerza + rendimiento', items: ['p52','p49'], regular: 405, price: 369, gift: G, image: 'img/promos/d08.jpg', active: true },
    { id: 'pk-d09', name: 'Pack Whey Gold Pro y Creatina', tagline: 'Proteína + fuerza + recuperación', items: ['p62','p78'], regular: 291, price: 255, gift: G, image: 'img/promos/d09.jpg', active: true },
    { id: 'pk-d10', name: 'Pack Mass y Creatina', tagline: 'Volumen + fuerza + recuperación', items: ['p25','p41'], regular: 305, price: 269, gift: G, image: 'img/promos/d10.jpg', active: true },
    { id: 'pk-d11', name: 'Pack Pre-entreno Completo', tagline: 'Energía + resistencia + enfoque', items: ['p83','p33'], regular: 189, price: 154, extras: ['One Pre NOX · sobre 20 g'], gift: G, image: 'img/promos/d11.jpg', active: true },
    { id: 'pk-d12', name: 'Pack Fuerza y Recuperación', tagline: 'Proteína + fuerza + recuperación', items: ['p73','p82'], regular: 355, price: 319, gift: G, image: 'img/promos/d12.jpg', active: true },
    { id: 'pk-d13', name: 'Pack Proteína y Fuerza', tagline: 'Músculo + recuperación + rendimiento', items: ['p66','p16'], regular: 224, price: 189, gift: G, image: 'img/promos/d13.jpg', active: true },
    { id: 'pk-d14', name: 'Pack Proteína y Recuperación', tagline: 'Combo de fuerza, masa y recuperación', items: ['p03','p31'], regular: 265, price: 229, gift: G, image: 'img/promos/d14.jpg', active: true },
    { id: 'pk-d15', name: 'Pack Volumen y Fuerza', tagline: 'Masa + creatina', items: ['p13','p59'], regular: 215, price: 179, gift: G, image: 'img/promos/d15.jpg', active: true },
    { id: 'pk-d16', name: 'Pack Volumen y Fuerza', tagline: 'Masa + creatina', items: ['p49','p54'], regular: 210, price: 175, gift: G, image: 'img/promos/d16.jpg', active: true },
    { id: 'pk-d17', name: 'Pack Proteína y Fuerza', tagline: 'Whey + creatina', items: ['p48','p58'], regular: 390, price: 349, gift: G, image: 'img/promos/d17.jpg', active: true },
    { id: 'pk-d18', name: 'Pack Proteína y Fuerza', tagline: 'Whey + creatina', items: ['p44','p71'], regular: 270, price: 235, gift: G, image: 'img/promos/d18.jpg', active: true },
    { id: 'pk-d19', name: 'Pack Proteína y Fuerza', tagline: 'Whey + creatina + EAA', items: ['p10','p69','p21'], regular: 385, price: 349, gift: G, image: 'img/promos/d19.jpg', active: true },
    { id: 'pk-d20', name: 'Pack Proteína y Fuerza', tagline: 'Whey + creatina + BCAA/EAA', items: ['p15','p62','p20'], regular: 361, price: 325, gift: G, image: 'img/promos/d20.jpg', active: true },
    { id: 'pk-d21', name: 'Pack Proteína y Fuerza', tagline: 'Whey + creatina + Omega-3', items: ['p04','p67','p99'], regular: 566, price: 529, gift: G, image: 'img/promos/d21.jpg', active: true }
  ];

  // Navidad Fitness · diciembre 2026: combos con creatina (flyers en img/promos/navidad).
  // group 'cx': Combo 1 y Combo 2 de cada proteína, con 2 creatinas a escoger (un pack por creatina).
  // group 'cg': combos de proteína + creatina con 3 regalos. sheet: el flyer donde sale.
  const NF = 'img/promos/navidad/';
  const CXO = { 1: [['p45', 'Ultimate 120 g'], ['p40', 'Universe 150 g']], 2: [['p20', 'Supreme 250 g'], ['p39', 'Level Pro 250 g']] };
  // [familia, flyer, proteína, tamaño, combo 1 regular, combo 1 precio, combo 2 regular, combo 2 precio]
  const CX = [
    ['BigM', 'n04', 'p55', '1 kg', 160, 134, 175, 144], ['BigM', 'n04', 'p51', '3 kg', 179, 154, 195, 164], ['BigM', 'n04', 'p50', '5 kg', 230, 204, 245, 214],
    ['Mass Pro', 'n05', 'p23', '10 lb', 270, 245, 285, 255], ['Mass Pro', 'n05', 'p26', '15 lb', 315, 289, 330, 299],
    ['Nitro Whey', 'n06', 'p63', '1.1 kg', 170, 144, 185, 154], ['Nitro Whey', 'n06', 'p02', '3 kg', 250, 224, 265, 234], ['Nitro Whey', 'n06', 'p77', '5 kg', 350, 324, 365, 334],
    ['Whey Gold Pro', 'n07', 'p62', '2.4 lb', 215, 189, 230, 199], ['Whey Gold Pro', 'n07', 'p58', '5.5 lb', 300, 275, 315, 285],
    ['ISO Whey', 'n08', 'p71', '1.1 kg', 205, 179, 220, 189], ['ISO Whey', 'n08', 'p98', '3 kg', 345, 319, 360, 329], ['ISO Whey', 'n08', 'p84', '5 kg', 489, 425, 505, 435],
    ['ISO Gold Whey', 'n09', 'p69', '2.4 lb', 230, 205, 245, 215], ['ISO Gold Whey', 'n09', 'p67', '5.5 lb', 400, 375, 415, 385],
    ['Whey Pro', 'n10', 'p60', '1.1 kg', 135, 105, 150, 119], ['Whey Pro', 'n10', 'p31', '3 kg', 195, 169, 210, 179], ['Whey Pro', 'n10', 'p74', '5 kg', 245, 219, 260, 229]
  ];
  CX.forEach(([fam, sh, pid, size, r1, p1, r2, p2]) => [[1, r1, p1], [2, r2, p2]].forEach(([tier, reg, price]) => CXO[tier].forEach(([cid, cl], k) => packs.push({
    id: 'cx-' + pid + '-' + tier + 'ab'[k], group: 'cx', fam, size, tier, name: 'Combo ' + tier + ' · ' + fam + ' ' + size + ' + creatina ' + cl,
    tagline: fam + ' ' + size + ' + creatina ' + cl + ' + shaker', items: [pid, cid], regular: reg, price, gift: 'Shaker MQG', sheet: NF + sh + '.jpg', active: true
  }))));
  // creatinas de los combos con regalos, en el orden de los flyers
  const CGC = [['p100', 'BPI Creatine'], ['p13', 'RC Creatine XS'], ['p03', 'Dragon Pharma Creatine'], ['p46', 'Insane Labz Creatine'], ['p01', 'Innovate Crea One'],
    ['p44', 'Ultimate Nutrition Creatine'], ['p14', 'CreaKong Creatine'], ['p96', 'Universe 100% Creatine'], ['p06', 'ADN Creatine'], ['p19', 'Evogen Creatine'],
    ['p79', 'Level Pro Creatine'], ['p22', 'Impact Creatine (MyProtein)'], ['p80', 'Dymatize Creatine'], ['p48', 'Optimum Nutrition Creatine']];
  const CG = [
    ['BigM 1 kg', 'n01', 'p55', [164, 164, 180, 180, 180, 184, 184, 194, 184, 180, 184, 200, 204, 204]],
    ['ISO Whey 1.1 kg', 'n02', 'p71', [204, 204, 210, 210, 210, 214, 214, 220, 214, 220, 224, 240, 244, 244]],
    ['Nitro Whey 1.1 kg', 'n03', 'p63', [174, 174, 180, 180, 174, 184, 184, 194, 184, 190, 194, 210, 214, 214]]
  ];
  CG.forEach(([fam, sh, pid, prices]) => CGC.forEach(([cid, cl], k) => packs.push({
    id: 'cg-' + pid + '-' + cid, group: 'cg', fam, name: 'Combo ' + fam + ' + ' + cl, tagline: fam + ' + ' + cl,
    items: [pid, cid], price: prices[k], gift: 'Shaker MQG + Straps + Botella X-B', sheet: NF + sh + '.jpg', active: true
  })));

  // los productos de los packs arrancan con stock en ambas sedes
  packs.forEach((pk) => pk.items.forEach((id) => {
    const p = products.find((x) => x.id === id);
    if (p) { p.stock.moquegua = Math.max(p.stock.moquegua, 6); p.stock.ilo = Math.max(p.stock.ilo, 4); }
  }));

  const sedes = {
    moquegua: {
      name: 'Moquegua', title: 'Sede Moquegua',
      address: 'Calle Libertad con Turque Podesta, metros más arriba de la UNAM, a espaldas de la Posta Central',
      hours: 'Lun a Sáb 10:00 a.m. – 8:00 p.m. · Domingo cerrado',
      whatsapp: '51916927604',
      instagram: 'https://www.instagram.com/suplementos_mqg__moquegua/',
      maps: 'https://www.google.com/maps/search/?api=1&query=Calle+Libertad+Moquegua+Peru',
      cover: 'img/productos/p67.jpg',
      deliveryFee: 0,
      deliveryNote: 'Delivery GRATIS en Moquegua'
    },
    ilo: {
      name: 'Ilo', title: 'Sede Ilo',
      address: 'Av. Miramar, dentro de las galerías del Malecón Costero, al lado de EsSalud y frente al Parque del Niño',
      hours: 'Lun a Sáb 10:00 a.m. – 7:00 p.m. · Domingo cerrado',
      whatsapp: '51938344258',
      instagram: 'https://www.instagram.com/suplementos_mqg_ilo/',
      maps: 'https://www.google.com/maps/search/?api=1&query=Parque+del+Ni%C3%B1o+Malec%C3%B3n+Costero+Ilo+Peru',
      cover: 'img/productos/p24.jpg',
      deliveryFee: 5,
      deliveryNote: 'Delivery en Ilo por S/ 5'
    }
  };

  // igual a la ruleta física de la tienda (en el orden de las agujas del reloj, desde arriba)
  const prizes = [
    { id: 'w1', label: '¡Perdiste!', type: 'none', value: 0, weight: 20, color: '#14161C' },
    { id: 'w2', label: 'Vuelve a intentarlo', type: 'retry', value: 0, weight: 14, color: '#F3F3F1' },
    { id: 'w3', label: '10% dscto.', type: 'pct', value: 10, weight: 10, color: '#14161C' },
    { id: 'w4', label: 'Straps', type: 'gift', value: 'Straps', weight: 6, color: '#F3F3F1' },
    { id: 'w5', label: '5% dscto.', type: 'pct', value: 5, weight: 20, color: '#14161C' },
    { id: 'w6', label: 'Perdiste', type: 'none', value: 0, weight: 20, color: '#F3F3F1' },
    { id: 'w7', label: '15% dscto.', type: 'pct', value: 15, weight: 3, color: '#14161C' },
    { id: 'w8', label: 'Botella XB', type: 'gift', value: 'Botella X-B', weight: 7, color: '#F3F3F1' }
  ];

  const settings = {
    firstPct: 5,            // % extra en la 1ra compra por la web
    giftThreshold: 250,     // compra mínima para regalo por monto
    thresholdGift: 'Shaker MQG',
    stampMin: 50,           // compra mínima (S/) para ganar sello y usar el descuento de la tarjeta
    theme: 'auto',          // decoración navideña: auto (1 dic – 6 ene) | navidad | normal
    wheelNone: true,
    // promos de verano: cada proteína con el quemador que elija el cliente.
    // precio = proteína + quemador − descuento del quemador − céntimos (S/ 300 − 30 − 0.10 = S/ 269.90)
    combo: {
      active: true,
      title: 'Proteína + quemador',
      proteins: ['p94', 'p73', 'p84', 'p77', 'p69', 'p68', 'p71', 'p67', 'p65', 'p70', 'p66', 'p63', 'p62', 'p58', 'p61', 'p07', 'p08', 'p02', 'p05'],
      burners: [{ id: 'p75', off: 30, us: true }, { id: 'p88', off: 30, us: true }, { id: 'p86', off: 30, us: true }, { id: 'p87', off: 30, us: true }, { id: 'p33', off: 15 }],   // us: quemador americano
      gifts: ['Shaker MQG', 'Straps', 'Porta proteína'],
      cents: 0.1,
      round: '9.90'
    },
    loyalty5: 10,           // % en la 5ta compra
    loyalty10: 15,          // % en la 10ma compra
    instagram: 'https://www.instagram.com/suplementos_mqg__moquegua/',
    adminPin: 'mqg2026',
    raffleMonth: new Date().toISOString().slice(0, 7),
    rafflePrize: 'Un Pack Fuerza Total + Shaker MQG',
    packAddon: 'Agregando S/ 10 a tu compra te llevas una barra o brownie proteico (Warrior Raw, Warrior Crunch o Brownie MyProtein). Pídelo en Notas al hacer tu pedido.'
  };

  return { CATS, products, packs, sedes, prizes, settings };
})();
