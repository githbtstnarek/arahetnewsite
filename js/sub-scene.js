// Страница «Подписка»: реальное фото WMF 9000 S+ и отрендеренные кофе, стакан и зёрна
window.subScene = function (canvas, stage) {
  const c = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const load = (s) => { const i = new Image(); i.decoding = 'async'; i.src = s; return i; }, ok = (i) => i && i.complete && i.naturalWidth;
  const small = innerWidth < 820, N = 22;
  const low = load('img/sub/wmf9000-ns.webp'), big = load('img/sub/wmf9000-n.webp');
  const cups = []; low.onload = () => { for (let i = 0; i < N; i++) cups[i] = load(`img/sub/cup/${String(i).padStart(2, '0')}.webp`); };
  const beans = [0, 1, 2, 3, 4, 5].map(i => load(`img/sub/bean${i}.webp`)), soft = [];
  beans.forEach((b, i) => { b.onload = () => { // размытые копии для глубины резкости
    soft[i] = [3, 9].map(r => { const q = document.createElement('canvas'); q.width = q.height = 200; const g = q.getContext('2d'); g.filter = `blur(${r}px)`; g.drawImage(b, 24, 24, 152, 152); return q; });
  }; });
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const B = Array.from({ length: small ? 18 : 30 }, (_, i) => { const z = i % 5 === 0 ? 2 : i % 2; return { x: rnd(), y: rnd(), z, k: i % 6, s: [.045, .062, .13][z] * (.85 + rnd() * .4), v: [.012, .02, .036][z], r: rnd() * 6.3, w: (rnd() - .5) * .5 }; });

  // Координаты в пикселях исходного фото 656×1192
  const PW = 656, PH = 1192;
  // На телефоне машина стоит над заголовком: F — нижний край в первом и последнем шаге
  const S = stage.querySelectorAll('.sbx-steps section'), ends = [S[0], S[S.length - 1]];
  let F = [0, 0], T = 0; // T — правый край самого длинного заголовка: зёрна летят правее
  const fit = () => { F = ends.map(e => Math.min(80 + .4 * H, e ? e.firstElementChild.getBoundingClientRect().top - e.getBoundingClientRect().top - 10 : 1e4));
    const o = canvas.getBoundingClientRect().left; T = Math.max(0, ...[...stage.querySelectorAll('.sbx-steps :is(h1,h2)')].map(h => { const q = document.createRange(); q.selectNodeContents(h); return q.getBoundingClientRect().right - o; })); };
  const frames = (W, H) => W >= 820 ? [
    { s: .8 * H / PH, px: 328, x: .725 * W, py: PH, y: .93 * H, b: 1, o: 0 },
    { s: H / 500, px: 36, x: .5 * W, py: 135, y: .5 * H, b: 1, o: 0 },
    { s: H / 620, px: 30, x: .5 * W, py: 480, y: .53 * H, b: 0, o: 0 },
    { s: H / 540, px: 36, x: .5 * W, py: 925, y: .53 * H, b: 0, o: 0 },
    { s: .8 * H / PH, px: 328, x: .725 * W, py: PH, y: .93 * H, b: .7, o: 1 }
  ] : [
    { s: (F[0] - 76) / PH, px: 328, x: .5 * W, py: PH, y: F[0], b: 1, o: 0 },
    { s: W / 350, px: 182, x: .5 * W, py: 140, y: .34 * H, b: 1, o: 0 },
    { s: W / 400, px: 328, x: .5 * W, py: 480, y: .35 * H, b: 0, o: 0 },
    { s: Math.min(W / 370, H / 760), px: 328, x: .5 * W, py: 940, y: .36 * H, b: 0, o: 0 },
    { s: (F[1] - 76) / PH, px: 328, x: .5 * W, py: PH, y: F[1], b: .7, o: 1 }
  ];
  // Названия напитков на экране машины: на языке сайта, на фото они стёрты
  const MENU = {
    ru: ['Эспрессо', 'Кафе крем', 'Кофе с молоком', 'Молоко', 'Какао', 'Капучино', 'Латте макиато', 'Молочная пена'],
    hy: ['Էսպրեսո', 'Կաֆե կրեմ', 'Կաթով սուրճ', 'Կաթ', 'Կակաո', 'Կապուչինո', 'Լատե մակիատո', 'Կաթի փրփուր'],
    en: ['Espresso', 'Café crème', 'Coffee with milk', 'Milk', 'Cocoa', 'Cappuccino', 'Latte macchiato', 'Milk foam']
  }, MX = [189, 277, 374, 470];
  const labels = (X, Y, s) => {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,.9)';
    (MENU[document.documentElement.lang] || MENU.ru).forEach((w, i) => {
      const n = i % 4, font = (z) => { c.font = `500 ${z * s}px Onest,"Noto Sans Armenian",sans-serif`; }; font(8.4);
      const m = c.measureText(w).width / s, max = n % 3 ? 82 : 66; if (m > max) font(8.4 * max / m);
      c.fillText(w, X + MX[n] * s, Y + (i < 4 ? 468.6 : 566.2) * s);
    });
    c.restore();
  };
  const ease = (t) => t * t * (3 - 2 * t);
  let W = 0, H = 0, D = 1, seen = true, cur = null, pour = 0, last = 0, mx = 0, my = 0, sx = 0, sy = 0;
  const size = () => { W = canvas.clientWidth; H = canvas.clientHeight; D = Math.min(devicePixelRatio || 1, 2); canvas.width = W * D; canvas.height = H * D; cur = null; fit(); };
  const ro = new ResizeObserver(size); ro.observe(canvas); ends.forEach(e => e && [...e.children].forEach(n => ro.observe(n))); size();
  const io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; }); io.observe(canvas);
  const move = (e) => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; } };
  if (!still) addEventListener('pointermove', move);

  const drawBeans = (front, t, p, a) => {
    if (a < .01) return;
    for (const b of B) {
      if ((b.z === 2 && (small || b.x >= .5)) !== front || !soft[b.k]) continue;
      const u = (((b.y + t * b.v + p * (.14 + b.z * .16)) % 1) + 1) % 1, S = b.s * Math.min(H, W * 1.3) * 1.5;
      const side = b.z === 2, bx = side ? (b.x < .5 ? b.x * .2 : .9 + (b.x - .5) * .2) : b.x; // крупные зёрна не закрывают машину
      const lo = small ? 0 : Math.max(.43 * W, T + S / 2 + 16 * (b.z + 1)), x = lo + (side && b.x < .5 ? bx * .3 : bx) * (W - lo) + sx * (b.z + 1) * -26, y = (u * 1.3 - .15) * H + sy * (b.z + 1) * -20;
      c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(b.r + t * b.w + p * b.w * 3);
      c.drawImage(b.z === 1 ? beans[b.k] : soft[b.k][b.z === 2 ? 1 : 0], -S / 2, -S / 2, S, S); c.restore();
    }
  };
  const frame = (ms) => {
    if (!canvas.isConnected) { ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move); return; } // ушли на другую страницу
    if (!window.HOLD) requestAnimationFrame(frame);
    if (!seen || !W || !H) return;
    const t = still ? 0 : ms / 1000, dt = Math.min(.05, t - last); last = t;
    const K = frames(W, H), p = Math.min(3.999, Math.max(0, -stage.getBoundingClientRect().top / H));
    const i = Math.floor(p), f = ease(Math.min(1, Math.max(0, (p - i - .1) / .8))), a = K[i], b = K[i + 1], g = {};
    for (const q of ['px', 'x', 'py', 'y', 'b', 'o']) g[q] = a[q] + (b[q] - a[q]) * f;
    g.s = Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * f);
    const k = !cur || still || window.HOLD ? 1 : 1 - Math.exp(-dt * 9); cur = cur || g;
    for (const q in g) cur[q] += (g[q] - cur[q]) * k;
    sx += (mx - sx) * .06; sy += (my - sy) * .06;
    // Кофе наливается сам, когда камера доехала до стакана
    if (p < 2.35) pour = 0; else if (still || window.HOLD) pour = window.HOLD && window.POUR != null ? window.POUR : 1; else if (p > 2.72) pour = Math.min(1, pour + dt / 4.2);
    const s = cur.s, X = cur.x - cur.px * s + sx * -10, Y = cur.y - cur.py * s;
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H); c.imageSmoothingQuality = 'high';
    // Студийный полутон за машиной и тень на полу
    const cx = X + 328 * s, cy = Y + 620 * s, rr = 900 * s, gr = c.createRadialGradient(cx, cy, 0, cx, cy, rr);
    const l = 1 - cur.o; gr.addColorStop(0, `rgba(196,188,181,${.62 * l})`); gr.addColorStop(.5, `rgba(214,207,201,${.34 * l})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    drawBeans(false, t, p, cur.b);
    c.save(); c.translate(cx, Y + (PH - 6) * s); c.scale(1, .085); const q = 470 * s, sh = c.createRadialGradient(0, 0, q * .3, 0, 0, q);
    sh.addColorStop(0, 'rgba(22,10,4,.75)'); sh.addColorStop(.6, 'rgba(22,10,4,.28)'); sh.addColorStop(1, 'rgba(22,10,4,0)'); c.fillStyle = sh; c.fillRect(-q, -q, q * 2, q * 2); c.restore();
    const im = s * D > 1.2 && ok(big) ? big : ok(low) ? low : big; if (ok(im)) { c.drawImage(im, X, Y, PW * s, PH * s); labels(X, Y, s); }
    // Стакан стоит на поддоне, струя начинается от носика
    const v = pour * (N - 1), n = Math.floor(v), e = v - n, Z = 425, L = X + (328 - Z / 2 + 2) * s, U = Y + (1100 - Z * .9527) * s;
    const near = Math.min(1, Math.max(0, (p - 2.05) / .35));
    if (near > 0 && ok(cups[n])) {
      c.save(); c.beginPath(); c.rect(L, Y + 777 * s, Z * s, 420 * s); c.clip();
      c.globalAlpha = near; c.drawImage(cups[n], L, U, Z * s, Z * s);
      if (e > .02 && ok(cups[n + 1])) { c.globalAlpha = near * e; c.drawImage(cups[n + 1], L, U, Z * s, Z * s); }
      c.restore();
    }
    drawBeans(true, t, p, cur.b);
    stage.style.setProperty('--o', cur.o);
  };
  window.FRAME = frame; requestAnimationFrame(frame);
};
