(async () => {
  const summit = document.querySelector('.summit'),
    c = summit.getContext('2d');
  if (!c) return;
  const { sin, cos, pow, PI, min, max } = Math,
    tau = 2 * PI;
  const paper = '#fbf9f5',
    red = '#ac1f27';
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  function ink(g, pts, color, w = 1, fill = '') {
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x, y);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (w) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.stroke();
    }
  }
  function dot(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fill();
  }
  function loop(n, fn) {
    return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  }
  function cross(g, x, y, d = 5) {
    ink(
      g,
      [
        [x - d, y],
        [x + d, y],
      ],
      '#ad8f83',
      0.7,
    );
    ink(
      g,
      [
        [x, y - d],
        [x, y + d],
      ],
      '#ad8f83',
      0.7,
    );
  }
  function pin(g, x, y, r = 4, color = red) {
    dot(g, x, y, r + 2, paper);
    dot(g, x, y, r, color);
  }
  function ring(g, x, y, r, color, w) {
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  const cx = 360,
    cy = 337;
  const state = { yaw: 0, pitch: 0.455, n: 250 };
  const basePitch = state.pitch;
  const panel = summit.parentElement;
  const { round } = Math;
  function wave(t) {
    return (
      sin(t * 3 + 1.3) * 0.051 +
      sin(t * 5 - 0.75) * 0.042 +
      sin(t * 11 + 0.8) * 0.018 +
      sin(t * 20 + 0.9) * 0.012
    );
  }
  function ridge(t, h) {
    const a = t + 0.11 * sin(6 * t + 2 * h) + 0.22 * h;
    const grooves =
      sin(23 * a + 2 * h) +
      0.53 * sin(43 * a - h) +
      0.33 * sin(74 * a) +
      0.18 * sin(111 * a + 0.5 * h);
    const r =
      (55 + 199 * pow(1 - h, 1.52)) *
      (1 + wave(a) + 0.055 * sin(a * 7 - 4 * h) + 0.026 * grooves + 0.028 * sin(a * 15 + 8 * h));
    const x = r * cos(t) - h * 15 + 5 * sin(h * 6.28);
    const y = r * sin(t);
    const z =
      235 * h -
      (1 - 0.74 * h ** 4) * (7 * sin(4 * a - h * 5) * h + 2.6 * sin(8 * t + 1) + 1.6 * sin(21 * a));
    return [x, y, z];
  }
  const rows = 76,
    cols = 360;
  panel.setAttribute('aria-busy', 'true');
  const layers = [];
  let start = performance.now();
  for (let i = 0; i <= rows; i++) {
    layers.push(loop(cols, j => ridge(j * tau, i / rows)));
    if (performance.now() - start > 12) {
      if (window.scheduler?.yield) await scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  const crater = Array.from({ length: 15 }, (_, k) =>
    layers[rows].map(([x, y, z]) => {
      const f = 1 - (k + 1) / 16;
      return [(x + 15) * f - 15, y * f, 235 + (z - 235) * f - 13 * (1 - f)];
    }),
  );
  const trail = loop(456, (u) => ridge(0.35 + u * 2.2, 0.015 + 0.93 * u));
  const markers = [0, 98, 205, 323, 456];
  const sky = document.createElement('canvas');
  sky.width = 1440;
  sky.height = 1152;
  const bg = sky.getContext('2d');
  bg.scale(2, 2);
  for (let i = 0; i < 34; i++)
    for (let j = 0; j < 30; j++) {
      const x = i * 20 + 25,
        y = j * 17 + 28;
      dot(
        bg,
        x,
        y,
        0.68,
        'rgba(134,86,68,' +
          max(0, 0.5 * (1 - ((x - cx) / 345) ** 2 - ((y - 284) / 257) ** 2)) +
          ')',
      );
    }
  for (const [x, y] of [
    [121, 130],
    [586, 93],
    [87, 406],
    [610, 429],
    [272, 513],
  ])
    cross(bg, x, y);
  c.scale(2, 2);
  const terrain = sky.cloneNode();
  const surface = terrain.getContext('2d');
  surface.scale(2, 2);
  let frame, routePixels, visibleTrail, lastYaw, lastPitch, lastPin;
  let moving = false;
  function drawTerrain(g) {
    const ca = cos(state.yaw),
      sa = sin(state.yaw),
      ct = cos(state.pitch),
      st = sin(state.pitch);
    // Rotate the terrain around its vertical axis before projecting the elevation.
    const project = ([x, y, z]) => [cx + ca * x - sa * y, cy + (sa * x + ca * y) * st - z * ct];
    const plane = (t, r) => project([r * cos(t), r * sin(t), 0]);
    g.save();
    g.clearRect(0, 0, 720, 576);
    g.drawImage(sky, 0, 0, 720, 576);
    g.save();
    g.setLineDash([3, 5]);
    ink(
      g,
      loop(200, (t) => plane(t * tau, 305)),
      '#b5948b',
      0.8,
    );
    ink(
      g,
      [
        [cx, 36],
        [cx, 523],
      ],
      '#a67368',
      0.65,
    );
    ink(g, [plane(0, 319), plane(PI, 319)], '#b68978', 0.6);
    g.restore();
    for (let i = 0; i < 144; i++) {
      const a = (tau * i) / 144;
      ink(g, [plane(a, 312), plane(a, i % 6 ? 316 : 324)], i % 6 ? '#cfbdb2' : '#935b50', 0.8);
    }
    const step = moving ? 3 : 1;
    const projectRing = (ring) => {
      g.beginPath();
      for (let i = 0; i <= cols; i += step) {
        const [x, y, z] = ring[i];
        g.lineTo(cx + ca * x - sa * y, cy + (sa * x + ca * y) * st - z * ct);
      }
    };
    const near = [];
    for (let i = 0; !moving && i < cols; i += 2) {
      if (sin((tau * i) / cols + state.yaw) >= 0) near.push(i);
    }
    for (let k = 0; k <= rows; k++) {
      const h = k / rows;
      const span = 262 - 196 * h;
      const grad = g.createLinearGradient(cx - span, 0, cx + span, 0);
      const opacity = 0.4 + 0.58 * pow(h, 0.58);
      for (const [pos, rgb] of [
        [0, '167,58,41'],
        [0.25, '201,88,66'],
        [0.5, '171,43,33'],
        [0.72, '98,17,28'],
        [1, '62,11,29'],
      ])
        grad.addColorStop(pos, 'rgba(' + rgb + ',' + opacity + ')');
      projectRing(layers[k]);
      g.fillStyle = paper;
      g.fill();
      g.lineWidth = k % 5 === 0 ? 1.42 : 0.84;
      g.strokeStyle = grad;
      g.stroke();
      if (k && !moving) {
        g.beginPath();
        for (const i of near) {
          g.moveTo(...project(layers[k - 1][i]));
          g.lineTo(...project(layers[k][i]));
        }
        g.lineWidth = 0.55;
        g.strokeStyle = 'rgba(110,19,26,.15)';
        g.stroke();
      }
    }
    for (const ringPoints of crater) {
      projectRing(ringPoints);
      g.fillStyle = '#f8eee7';
      g.fill();
      g.strokeStyle = '#681425';
      g.lineWidth = 0.85;
      g.stroke();
    }
    const xy = trail.map(project);
    const visible = trail.map(([x, y]) => sa * x + ca * y > 0);
    routePixels = xy;
    visibleTrail = visible;
    for (const [color, w] of [
      [paper, 4.6],
      [red, 1.85],
    ]) {
      g.beginPath();
      for (let i = 1; i < xy.length; i++)
        if (visible[i] && visible[i - 1]) {
          g.moveTo(...xy[i - 1]);
          g.lineTo(...xy[i]);
        }
      g.strokeStyle = color;
      g.lineCap = 'round';
      g.lineWidth = w;
      g.stroke();
    }
    for (const n of markers) if (visible[n]) pin(g, ...xy[n], 4);
    const spot = plane(PI / 2, 318);
    pin(g, ...spot, 4.4);
    g.restore();
  }

  function render() {
    frame = 0;
    const scale = moving ? 1 : 2;
    if (summit.width !== 720 * scale) {
      summit.width = 720 * scale;
      summit.height = 576 * scale;
      c.scale(scale, scale);
    }
    // Draw directly while rotating. Cache the full view for marker-only updates.
    if (moving) {
      lastYaw = undefined;
      drawTerrain(c);
    } else {
      if (state.yaw !== lastYaw || state.pitch !== lastPitch) {
        drawTerrain(surface);
        lastYaw = state.yaw;
        lastPitch = state.pitch;
        c.clearRect(0, 0, 720, 576);
        c.drawImage(terrain, 0, 0, 720, 576);
      } else if (lastPin) {
        // Only restore the area covered by the moving marker.
        const [x, y] = lastPin.map(v => Math.floor(v) - 16);
        c.clearRect(x, y, 32, 32);
        c.drawImage(terrain, x * 2, y * 2, 64, 64, x, y, 32, 32);
      }
    }
    lastPin = null;
    const index = round(state.n);
    if (visibleTrail[index]) {
      lastPin = routePixels[index];
      const [x, y] = lastPin;
      ring(c, x, y, 13, red, 1.1);
      pin(c, x, y, 5.6);
    }
  }
  function refresh() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  let drag = null;
  function settle() {
    moving = false;
    refresh();
  }
  const clampPitch = (p) => min(0.585, max(0.245, p));
  function adjust(yaw, pitch = state.pitch) {
    if (window.gsap) gsap.killTweensOf(state);
    if (window.gsap && !reduce.matches) {
      moving = true;
      gsap.to(state, {
        yaw,
        pitch: clampPitch(pitch),
        duration: 0.45,
        ease: 'power2.out',
        onUpdate: refresh,
        onComplete: settle,
      });
    } else {
      state.yaw = yaw;
      state.pitch = clampPitch(pitch);
      settle();
    }
  }
  function command(action) {
    if (action === 'reset') {
      state.n = 250;
      state.yaw = Math.atan2(sin(state.yaw), cos(state.yaw));
      adjust(0, basePitch);
    }
    if (action === 'left' || action === 'right')
      adjust(state.yaw + ((action === 'left' ? -1 : 1) * PI) / 6);
    if (action === 'up' || action === 'down')
      adjust(state.yaw, state.pitch + (action === 'up' ? 0.06 : -0.06));
  }
  summit.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    window.gsap?.killTweensOf(state);
    drag = { x: e.clientX, y: e.clientY, yaw: state.yaw, pitch: state.pitch, id: e.pointerId, width: summit.clientWidth };
    summit.setPointerCapture(e.pointerId);
    summit.classList.add('dragging');
  });
  summit.addEventListener('pointermove', (e) => {
    if (!drag && routePixels && !reduce.matches && e.pointerType !== 'touch') {
      const rect = summit.getBoundingClientRect();
      const x = (720 * (e.clientX - rect.left)) / rect.width,
        y = (576 * (e.clientY - rect.top)) / rect.height;
      let d = 58 ** 2,
        nearest = -1;
      routePixels.forEach(([a, b], i) => {
        const distance = (a - x) ** 2 + (b - y) ** 2;
        if (visibleTrail[i] && distance < d) {
          d = distance;
          nearest = i;
        }
      });
      if (nearest >= 0 && nearest !== state.n) {
        window.gsap?.killTweensOf(state, 'n');
        state.n = nearest;
        refresh();
      }
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    moving = true;
    const factor = 1 / drag.width;
    state.yaw = drag.yaw - (e.clientX - drag.x) * factor * tau;
    if (e.pointerType !== 'touch')
      state.pitch = clampPitch(drag.pitch + (e.clientY - drag.y) * factor * 0.95);
    refresh();
  });
  function release(e) {
    if (drag?.id === e.pointerId) {
      drag = null;
      summit.classList.remove('dragging');
      settle();
    }
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    summit.addEventListener(event, release);
  summit.addEventListener('keydown', (e) => {
    const action = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'up',
      ArrowDown: 'down',
      Home: 'reset',
    }[e.key];
    if (action) {
      e.preventDefault();
      command(action);
    }
  });
  panel
    .querySelectorAll('button')
    .forEach((b) => b.addEventListener('click', () => command(b.dataset.turn)));
  reduce.addEventListener('change', () => {
    window.gsap?.killTweensOf(state);
    settle();
  });
  render();
  panel.hidden = false;
  panel.removeAttribute('aria-busy');
  if (window.gsap && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) gsap.killTweensOf(state, 'n');
          if (e.isIntersecting && !reduce.matches && !drag) {
            const finish = () => marker.progress(1);
            const detach = () => window.removeEventListener('scroll', finish);
            const marker = gsap.fromTo(state, { n: 0 }, {
              n: 250, duration: 1.7, ease: 'power2.out', overwrite: 'auto',
              onUpdate: refresh, onComplete: detach, onInterrupt: detach,
            });
            window.addEventListener('scroll', finish, { once: true, passive: true });
          }
        }
      },
      { threshold: 0.22 },
    );
    observer.observe(summit);
  }

  function plate(el, kind) {
    const g = el.getContext('2d');
    g.scale(2, 2);
    const strokes = [];
    const line = (pts, ...style) => strokes.push(() => ink(g, pts, ...style));
    function grid() {
      for (let i = 0; i < 24; i++)
        for (let j = 0; j < 12; j++) dot(g, i * 24 + 17, j * 23 + 12, 1.1, '#d6c8c4');
    }
    if (kind < 2) {
      if (kind === 0) {
        for (let j = 0; j < 18; j++) {
          const pts = loop(220, (u) => {
            const t = u * tau,
              r = 255 - j * 13;
            return [
              300 + r * cos(t) * (1 + wave(t)),
              136 + r * 0.42 * sin(t) * (1 + 0.16 * sin(4 * t) + wave(t)),
            ];
          });
          line(pts, '#c29886', 0.9);
        }
        const pts = [
          [90, 126],
          [162, 95],
          [246, 155],
          [335, 82],
          [420, 129],
          [468, 82],
          [461, 162],
          [381, 212],
          [274, 193],
        ];
        for (const [a, b] of [
          [0, 1],
          [0, 2],
          [1, 2],
          [1, 3],
          [2, 3],
          [2, 8],
          [2, 4],
          [3, 4],
          [3, 5],
          [4, 5],
          [4, 6],
          [4, 7],
          [5, 6],
          [6, 7],
          [7, 8],
        ])
          line([pts[a], pts[b]], red, 1.6);
        for (const pt of pts) strokes.push(() => pin(g, ...pt, 6));
      } else {
        for (let j = 8; j >= 0; j--) {
          const y = 96 + j * 11;
          const pts = [
            [72, y],
            [302, y - 79],
            [523, y],
            [292, y + 74],
            [72, y],
          ];
          line(pts, j === 0 ? red : '#a78178', 1.4, paper);
          if (!j)
            for (let i = 0; i < 7; i++)
              line(
                [
                  [161 + 19 * i, 95 + 6 * i],
                  [313 + 19 * i, 44 + 6 * i],
                ],
                '#8e3936',
                1.7,
              );
        }
      }
    } else {
      for (let j = 0; j < 25; j++)
        line(
          loop(120, (u) => [u * 540 + 3, 133 + 89 * sin(u * 6.5 + j * 0.09)]),
          '#a4473b',
          0.96,
        );
    }

    let drawn = 0;
    function draw(progress) {
      const count = Math.ceil(progress * strokes.length);
      if (count < drawn || !drawn) {
        g.clearRect(0, 0, 600, 275);
        if (kind < 2) grid();
        drawn = 0;
      }
      while (drawn < count) strokes[drawn++]();
    }
    draw(1);
    el.dispatchEvent(new CustomEvent('bromo:plate', { bubbles: true, detail: draw }));
  }
  const plates = [...document.querySelectorAll('.model-section-grid > div:first-child')].map(target => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 550;
    canvas.setAttribute('aria-hidden', 'true');
    target.append(canvas);
    return canvas;
  });
  if (!('IntersectionObserver' in window)) {
    plates.forEach(plate);
    return;
  }
  const pending = new Set(plates);
  function drawOnce(canvas) {
    if (!pending.delete(canvas)) return;
    observer.unobserve(canvas);
    plate(canvas, plates.indexOf(canvas));
    if (!pending.size) window.removeEventListener('beforeprint', drawAll);
  }
  const drawAll = () => pending.forEach(drawOnce);
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) drawOnce(entry.target);
  }, { rootMargin: '400px 0px' });
  plates.forEach(canvas => observer.observe(canvas));
  window.addEventListener('beforeprint', drawAll);
})().catch(error => {
  const terrain = document.querySelector('.terrain');
  terrain.removeAttribute('aria-busy');
  if (terrain.hidden) terrain.classList.add('unavailable');
  console.error(error);
});
