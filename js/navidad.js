/* Suplementos MQG — decoración de temporada (Navidad y Verano).
   Se controla en Panel → Configuración → Decoración de temporada:
   · auto: Navidad del 1 de diciembre al 6 de enero y Verano del 7 de enero al 31 de marzo
   · navidad / verano: siempre esa · normal: apagada
   Para verlo en cualquier fecha: agrega ?tema=navidad, ?tema=verano o ?tema=normal a la dirección.
   Se carga en el <head> para que la página ya aparezca con el color correcto. */
(function () {
  const root = document.documentElement;
  const force = (location.search.match(/[?&]tema=(navidad|verano|normal)/) || [])[1];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let season = '';   // '' | 'navidad' | 'verano'

  function auto(d) {
    const m = d.getMonth(), day = d.getDate();
    if (m === 11 || (m === 0 && day <= 6)) return 'navidad';
    if (m <= 2) return 'verano';
    return '';
  }
  function decide(theme) {
    const t = force || theme || 'auto';
    if (t === 'navidad' || t === 'verano') return t;
    return t === 'auto' ? auto(new Date()) : '';
  }
  // textos que cambian por temporada: data-x (Navidad) y data-v (Verano)
  function texts() {
    document.querySelectorAll('[data-x], [data-v]').forEach((e) => {
      if (e.dataset.n === undefined) e.dataset.n = e.textContent;
      const want = season === 'navidad' && e.dataset.x !== undefined ? e.dataset.x : season === 'verano' && e.dataset.v !== undefined ? e.dataset.v : e.dataset.n;
      if (e.textContent !== want) e.textContent = want;
    });
  }
  function apply(theme) {
    if (theme) { try { localStorage.setItem('mqg_theme', theme); } catch (e) { /* sin espacio */ } }
    const was = season;
    season = decide(theme);
    root.classList.toggle('xmas', season === 'navidad');
    root.classList.toggle('summer', season === 'verano');
    if (document.body) { texts(); if (was !== season) particles(); }
  }

  // ---------- cuenta regresiva real (solo en Navidad) ----------
  // antes del 25: Navidad · del 25 al 31: Año Nuevo · en enero no se muestra
  function countdown() {
    if (season !== 'navidad') return null;
    const d = new Date(), y = d.getFullYear();
    if (d.getMonth() === 0) return { end: null };
    const navidad = new Date(y, 11, 25);
    return d < navidad ? { label: 'Faltan para Navidad', end: navidad } : { label: 'Faltan para Año Nuevo', end: new Date(y + 1, 0, 1) };
  }

  // ---------- ruleta: colores de la temporada (si los premios no traen el suyo) ----------
  function wheel(n) {
    const c = season === 'verano' ? ['#FF6B4A', '#FFF4DC', '#13B5AA', '#FFC21A'] : ['#C8202B', '#FFF1D6', '#14593D', '#FFC21A'];
    const out = Array.from({ length: n }, (_, i) => c[i % 4]);
    if (n > 2 && out[n - 1] === out[0]) out[n - 1] = out[n - 2] === c[2] ? c[3] : c[2];
    return out;
  }

  // ---------- portada: nieve en Navidad, destellos de sol en Verano ----------
  // solo se anima mientras la portada se ve, y nada si la persona pidió menos movimiento
  let raf = 0, io = null, onResize = null;
  function particles() {
    cancelAnimationFrame(raf); if (io) { io.disconnect(); io = null; } if (onResize) { window.removeEventListener('resize', onResize); onResize = null; }
    const c = document.getElementById('xsnow'); if (!c) return;
    const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height);
    if (!season) return;
    const sun = season === 'verano';
    const tints = ['255,194,26', '255,140,66', '255,236,190', '255,107,74'];
    let W = 0, H = 0, list = [], last = 0, visible = false;
    const make = (any) => {
      const z = Math.random();
      if (!sun) return { x: Math.random() * W, y: any ? Math.random() * H : -8, r: .8 + z * z * 2.6, v: 14 + z * 30, s: Math.random() * 6.3, a: .25 + z * .5 };
      return { x: Math.random() * W, y: any ? Math.random() * H : H + 20, r: 1.5 + z * z * 7, v: -(6 + z * 16), s: Math.random() * 6.3, a: .12 + z * .3, t: tints[(Math.random() * tints.length) | 0] };
    };
    const size = () => {
      const b = c.getBoundingClientRect(), k = Math.min(1.5, window.devicePixelRatio || 1);
      if (!b.width || (Math.round(b.width) === W && Math.round(b.height) === H)) return;
      W = Math.round(b.width); H = Math.round(b.height); c.width = W * k; c.height = H * k; ctx.setTransform(k, 0, 0, k, 0, 0);
      list = Array.from({ length: Math.min(sun ? 34 : 70, Math.round(W / (sun ? 38 : 18))) }, () => make(true));
      if (still) draw(0);
    };
    const draw = (dt) => {
      ctx.clearRect(0, 0, W, H);
      list.forEach((f, i) => {
        f.y += f.v * dt; f.s += dt * (sun ? .5 : .8); const x = f.x + Math.sin(f.s) * (sun ? 18 : 12);
        if (!sun) {
          if (f.y > H + 8) list[i] = make(false);
          ctx.globalAlpha = f.a * Math.min(1, (H - f.y) / (H * .25)); if (ctx.globalAlpha <= 0 || f.y > H) return;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.3); ctx.fill(); return;
        }
        if (f.y < -20) list[i] = make(false);
        const fade = Math.min(1, f.y / (H * .35), (H - f.y) / (H * .2)); if (fade <= 0) return;
        const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, f.r * 2.4);
        g.addColorStop(0, 'rgba(' + f.t + ',' + (f.a * fade) + ')'); g.addColorStop(1, 'rgba(' + f.t + ',0)');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, f.y, f.r * 2.4, 0, 6.3); ctx.fill();
      });
      ctx.globalAlpha = 1;
    };
    const loop = (t) => { if (!visible || !season) return; draw(Math.min(.05, (t - last) / 1000)); last = t; raf = requestAnimationFrame(loop); };
    onResize = size; size(); window.addEventListener('resize', size);
    if (still) return;
    io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; cancelAnimationFrame(raf); if (visible) { last = performance.now(); raf = requestAnimationFrame(loop); } });
    io.observe(c);
  }

  let cached = 'auto'; try { cached = localStorage.getItem('mqg_theme') || 'auto'; } catch (e) { /* privado */ }
  apply(cached);
  if (!document.body) document.addEventListener('DOMContentLoaded', () => { texts(); particles(); });
  window.MQG_XMAS = { apply, on: () => season === 'navidad', summer: () => season === 'verano', season: () => season, countdown, wheel };
})();
