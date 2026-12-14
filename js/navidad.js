/* Suplementos MQG — modo navideño.
   Se controla en Panel → Configuración → Decoración navideña:
   · auto: del 1 de diciembre al 6 de enero · navidad: siempre · normal: apagado
   Para verlo en cualquier fecha: agrega ?tema=navidad (o ?tema=normal) a la dirección.
   Se carga en el <head> para que la página ya aparezca con el color correcto. */
(function () {
  const root = document.documentElement;
  const force = (location.search.match(/[?&]tema=(navidad|normal)/) || [])[1];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = false;

  function season(d) { return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6); }
  function decide(theme) {
    const t = force || theme || 'auto';
    return t === 'navidad' || (t === 'auto' && season(new Date()));
  }
  function texts() {
    document.querySelectorAll('[data-x]').forEach((e) => {
      if (e.dataset.n === undefined) e.dataset.n = e.textContent;
      const want = active ? e.dataset.x : e.dataset.n;
      if (e.textContent !== want) e.textContent = want;
    });
  }
  function apply(theme) {
    if (theme) { try { localStorage.setItem('mqg_theme', theme); } catch (e) { /* sin espacio */ } }
    active = decide(theme);
    root.classList.toggle('xmas', active);
    if (document.body) { texts(); snow(); }
  }

  // ---------- cuenta regresiva real ----------
  // antes del 25: Navidad · del 25 al 31: Año Nuevo · en enero no se muestra
  function countdown() {
    if (!active) return null;
    const d = new Date(), y = d.getFullYear();
    if (d.getMonth() === 0) return { end: null };
    const navidad = new Date(y, 11, 25);
    return d < navidad ? { label: 'Faltan para Navidad', end: navidad } : { label: 'Faltan para Año Nuevo', end: new Date(y + 1, 0, 1) };
  }

  // ---------- ruleta: rojo, crema, pino y dorado ----------
  function wheel(n) {
    const c = ['#C8202B', '#FFF1D6', '#14593D', '#FFC21A'];
    const out = Array.from({ length: n }, (_, i) => c[i % 4]);
    if (n > 2 && out[n - 1] === out[0]) out[n - 1] = out[n - 2] === c[2] ? c[3] : c[2];
    return out;
  }

  // ---------- nieve: solo en la portada y solo mientras se ve ----------
  let started = false, visible = false, raf = 0;
  function snow() {
    const c = document.getElementById('xsnow'); if (!c || !active || started) { if (!active) cancelAnimationFrame(raf); return; }
    started = true;
    const ctx = c.getContext('2d'); let W = 0, H = 0, flakes = [], last = 0;
    const make = (any) => { const z = Math.random(); return { x: Math.random() * W, y: any ? Math.random() * H : -8, r: .8 + z * z * 2.6, v: 14 + z * 30, s: Math.random() * 6.3, a: .25 + z * .5 }; };
    const size = () => {
      const b = c.getBoundingClientRect(), k = Math.min(1.5, window.devicePixelRatio || 1);
      if (!b.width || (Math.round(b.width) === W && Math.round(b.height) === H)) return;
      W = Math.round(b.width); H = Math.round(b.height); c.width = W * k; c.height = H * k; ctx.setTransform(k, 0, 0, k, 0, 0);
      flakes = Array.from({ length: Math.min(70, Math.round(W / 18)) }, () => make(true));
      if (still) draw(0);
    };
    const draw = (dt) => {
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff';
      flakes.forEach((f, i) => {
        f.y += f.v * dt; f.s += dt * .8; const x = f.x + Math.sin(f.s) * 12;
        if (f.y > H + 8) flakes[i] = make(false);
        ctx.globalAlpha = f.a * Math.min(1, (H - f.y) / (H * .25)); if (ctx.globalAlpha <= 0 || f.y > H) return;
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.3); ctx.fill();
      });
    };
    const loop = (t) => { if (!visible || !active) return; draw(Math.min(.05, (t - last) / 1000)); last = t; raf = requestAnimationFrame(loop); };
    size(); window.addEventListener('resize', size);
    if (still) return;
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; cancelAnimationFrame(raf); if (visible) { last = performance.now(); raf = requestAnimationFrame(loop); } }).observe(c);
  }

  let cached = 'auto'; try { cached = localStorage.getItem('mqg_theme') || 'auto'; } catch (e) { /* privado */ }
  apply(cached);
  window.MQG_XMAS = { apply, on: () => active, countdown, wheel };
})();
