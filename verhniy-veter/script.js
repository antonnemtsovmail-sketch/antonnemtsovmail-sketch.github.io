(() => {
  // min и max: диапазон ветра в м/с. ax: где стоит человек с леером,
  // fx и fy: где змей висит в небе (доли ширины и высоты сцены).
  const KITES = [
    { id: 'delta', name: 'дельта', min: 2, max: 7, ax: 0.12, fx: 0.26, fy: 0.36, phase: 0 },
    { id: 'diamond', name: 'ромб', min: 3, max: 7, ax: 0.34, fx: 0.47, fy: 0.15, phase: 1.7 },
    { id: 'rokkaku', name: 'роккаку', min: 3, max: 9, ax: 0.56, fx: 0.67, fy: 0.42, phase: 3.1 },
    { id: 'box', name: 'коробчатый', min: 4, max: 11, ax: 0.78, fx: 0.86, fy: 0.13, phase: 4.4 },
  ];

  // Шкала Бофорта: верхняя граница балла в м/с и название ветра.
  const BEAUFORT = [
    [0.3, 'штиль'], [1.6, 'тихий'], [3.4, 'лёгкий'], [5.5, 'слабый'],
    [8, 'умеренный'], [10.8, 'свежий'], [Infinity, 'сильный'],
  ];

  const STATE_TEXT = { low: 'ветра мало', fly: 'летит', high: 'слишком сильно' };

  const hero = document.querySelector('.hero');
  const sky = hero.querySelector('.sky');
  const labels = sky.querySelector('.sky__labels');
  const ranges = document.querySelector('.ranges');
  const inputs = [...document.querySelectorAll('[data-wind-input]')];
  const out = document.getElementById('wind-out');
  const valueEl = document.querySelector('[data-wind-value]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const parts = KITES.map((k) => ({
    ...k,
    el: sky.querySelector(`.kite[data-kite="${k.id}"]`),
    line: sky.querySelector(`[data-line="${k.id}"]`),
    row: ranges.querySelector(`.range[data-kite="${k.id}"]`),
  }));

  let wind = 0; // что выставил человек
  let shown = 0; // что сейчас нарисовано, плавно догоняет wind
  let W = 0;
  let groundY = 0;
  let size = 0;
  let raf = 0;
  let last = 0;
  let visible = false;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
  const fmt = (w) => String(w).replace('.', ',');
  const points = (n) => (n === 1 ? 'балл' : n < 5 ? 'балла' : 'баллов');

  function beaufort(w) {
    const force = BEAUFORT.findIndex(([limit]) => w < limit);
    return { force, name: BEAUFORT[force][1] };
  }

  function describe(w) {
    const b = beaufort(w);
    const flying = KITES.filter((k) => w >= k.min && w <= k.max).map((k) => k.name);
    const head = b.force === 0
      ? 'Штиль.'
      : `${fmt(w)} м/с, ${b.name} ветер, ${b.force} ${points(b.force)} по шкале Бофорта.`;
    let tail;
    if (flying.length === KITES.length) tail = 'Летят все четыре змея.';
    else if (flying.length > 1) tail = `Летят ${flying.slice(0, -1).join(', ')} и ${flying.at(-1)}.`;
    else if (flying.length === 1) tail = `Летит только ${flying[0]}.`;
    else if (w < KITES[0].min) tail = 'Змеи лежат на траве и ждут ветра.';
    else tail = 'Для всех четырёх змеев это слишком сильно.';
    return `${head} ${tail}`;
  }

  function measure() {
    W = sky.clientWidth;
    groundY = sky.clientHeight - labels.offsetHeight;
    size = parts[0].el.offsetWidth;
  }

  // Где змей и как повёрнут при ветре w. t: время в секундах, null: без покачивания.
  function pose(p, w, t) {
    // Переход занимает полшага ползунка, поэтому картинка всегда совпадает с подписью.
    const lift = smooth((w - p.min) * 2 + 1); // 0: лежит, 1: в небе
    const over = smooth((w - p.max) * 2); // 1: сорвало ветром
    const span = clamp01((w - p.min) / (p.max - p.min));
    const ax = p.ax * W;
    const fx = p.fx * W;

    let x = lerp(ax + size * 0.7, fx, lift);
    let y = lerp(groundY - size * 0.42, lerp(p.fy + 0.16, p.fy, span) * groundY, lift);
    let r = lerp(-78, -10, lift);

    x = lerp(x, Math.min(W - size * 0.6, fx + W * 0.07), over);
    y = lerp(y, groundY * (0.5 + 0.55 * p.fy), over); // разная высота, чтобы сорванные змеи не слипались
    r = lerp(r, 30, over);

    if (t !== null) {
      const calm = lift * (1 - over);
      x += Math.sin(t * 0.9 + p.phase) * size * (0.1 + 0.16 * span) * calm
        + Math.sin(t * 6.3 + p.phase) * size * 0.3 * over;
      y += Math.sin(t * 1.4 + p.phase * 1.7) * size * 0.07 * calm
        + Math.cos(t * 5.1 + p.phase) * size * 0.22 * over;
      r += Math.sin(t * 0.9 + p.phase + 0.8) * (3 + 5 * span) * calm
        + Math.sin(t * 7.4 + p.phase) * 28 * over;
    }

    const slack = lerp(1 - lift * (0.5 + 0.4 * span), 0.05, over);
    return { ax, x, y, r, slack };
  }

  function draw(w, t) {
    for (const p of parts) {
      const s = pose(p, w, t);
      p.el.style.transform =
        `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-50%) rotate(${s.r.toFixed(1)}deg)`;
      // Леер провисает вниз и по ветру; чем сильнее ветер, тем он прямее.
      const dist = Math.hypot(s.x - s.ax, s.y - groundY);
      const cx = (s.ax + s.x) / 2 + dist * 0.12 * s.slack;
      const cy = Math.min(groundY, (groundY + s.y) / 2 + dist * 0.28 * s.slack);
      p.line.setAttribute(
        'd',
        `M${s.ax.toFixed(1)} ${groundY} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`,
      );
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    shown += (wind - shown) * (1 - Math.exp(-dt * 1.8));
    if (Math.abs(wind - shown) < 0.004) shown = wind;
    draw(shown, now / 1000);
    start();
  }

  function start() {
    if (raf || !visible || reduce.matches) return;
    raf = requestAnimationFrame(frame);
  }

  function drawStill() {
    shown = wind;
    draw(shown, null);
  }

  function setWind(w) {
    wind = w;
    const b = beaufort(w);
    for (const input of inputs) {
      input.value = w;
      input.setAttribute('aria-valuetext', b.force ? `${fmt(w)} м/с, ${b.name} ветер` : 'штиль');
    }
    hero.style.setProperty('--wind', w);
    ranges.style.setProperty('--wind', w);
    valueEl.textContent = fmt(w);
    out.textContent = describe(w);
    for (const p of parts) {
      const state = w < p.min ? 'low' : w > p.max ? 'high' : 'fly';
      p.row.dataset.state = state;
      p.row.querySelector('.range__state').textContent = STATE_TEXT[state];
    }
    if (reduce.matches) drawStill();
    else start();
  }

  for (const input of inputs) {
    input.addEventListener('input', () => setWind(Number(input.value)));
  }

  new ResizeObserver(() => {
    measure();
    if (reduce.matches) drawStill();
  }).observe(sky);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  }).observe(sky);

  reduce.addEventListener('change', () => {
    if (reduce.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      drawStill();
    } else {
      start();
    }
  });

  // При загрузке змеи лежат на траве и поднимаются по одному, пока ветер растёт до заданного.
  measure();
  draw(0, null);
  sky.classList.add('is-ready');
  setWind(Number(inputs[0].value));
})();
