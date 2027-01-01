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
  const panel = summit.closest('.terrain');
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
    for (let i = 0; i < 144; i += moving ? 2 : 1) {
      const a = (tau * i) / 144;
      ink(g, [plane(a, 312), plane(a, i % 6 ? 316 : 324)], i % 6 ? '#cfbdb2' : '#935b50', 0.8);
    }
    const step = moving ? 5 : 1;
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
      if (moving && k % 2) continue;
      const h = k / rows;
      const span = 262 - 196 * h;
      const grad = moving ? null : g.createLinearGradient(cx - span, 0, cx + span, 0);
      const opacity = 0.4 + 0.58 * pow(h, 0.58);
      if (grad) for (const [pos, rgb] of [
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
      g.strokeStyle = grad || 'rgba(155,47,39,' + opacity + ')';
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
    for (const ringPoints of (moving ? crater.filter((_, i) => i%3===0) : crater)) {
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

  // Weekly rainfall and cases from climate-sample.csv, checked against the CSV in QA.
  const samples = [[86.8,33],[60.1,28],[86.1,32],[63.7,24],[129.3,35],[135.4,50],[84.8,37],[65.3,28],[56.4,27],[79.1,27],[118.2,35],[83.0,35],[95.6,30],[103.7,33],[48.5,26],[36.0,33],[62.3,32],[92.6,40],[86.1,40],[70.2,40],[61.1,29],[55.6,34],[15.5,27],[29.6,24],[39.1,35],[9.8,21],[7.0,24],[7.0,23],[7.0,19],[24.8,19],[25.2,16],[7.0,10],[22.7,14],[21.8,23],[7.0,19],[7.0,13],[32.2,26],[7.0,25],[7.0,12],[7.0,24],[37.9,19],[7.0,14],[50.5,23],[77.0,24],[43.3,16],[64.6,17],[84.7,27],[90.8,27],[87.0,26],[52.9,21],[53.6,17],[110.9,39],[126.6,32],[82.1,35],[107.0,39],[111.0,34],[85.7,38],[74.4,30],[56.4,20],[96.9,37],[64.8,28],[130.6,37],[77.5,34],[71.0,30],[59.8,29],[84.3,32],[100.4,40],[78.3,24],[90.1,35],[39.6,29],[19.8,29],[7.0,22],[7.0,19],[7.0,30],[67.7,35],[40.8,25],[7.0,26],[29.1,21],[38.6,24],[7.0,21],[7.0,25],[7.0,14],[7.0,11],[7.0,12],[7.0,21],[26.9,19],[44.6,31],[7.0,24],[28.7,28],[7.0,26],[19.9,29],[7.0,24],[7.0,13],[49.1,28],[54.8,29],[19.4,20],[71.2,33],[67.9,23],[79.0,19],[35.6,12],[67.1,17],[110.7,28],[106.9,35],[64.9,26]];
  const choices = [...panel.querySelectorAll('.ux-controls button')];
  const pick = panel.querySelector('#week-picker');
  const readout = panel.querySelector('.dataset');
  const hint = panel.querySelector('.fig-hint');
  let view = 0, transition = 0, index = 68;
  const graphX = i => 86 + 596 * i / 103;
  const graphY = (v,i) => 456 - 262 * samples[i][v - 1] / (v === 1 ? 150 : 60);
  const hue = v => v === 1 ? '#176564' : '#a91c2a';
  const sampleName = i => (2024+Math.floor(i/52))+' · Week '+String(i%52+1).padStart(2,'0');
  function update() {
    if(!view)return;
    const value = samples[index][view-1] + (view===1?' mm':' cases');
    panel.querySelector('#period').textContent=sampleName(index);
    panel.querySelector('#reading').textContent=value;
    pick.value=index;
    pick.setAttribute('aria-valuetext', sampleName(index)+', '+value);
  }
  function axes(v,opacity){
    c.save();
    c.globalAlpha=opacity;
    c.fillStyle='#6c5850';
    c.font='500 '+(innerWidth<700?22:15)+'px "IBM Plex Sans"';
    c.textAlign='right';
    for(let j=0;j<=3;j++){
      const y=456-262*j/3;
      ink(c,[[86,y],[682,y]],'#d7c8bf',1);
      c.fillText(String(j*(v===1?50:20)),70,y+5);
    }
    c.textAlign='center';
    for (const [i,label] of [[0,'2024'],[26,'Jul'],[52,'2025'],[78,'Jul'],[103,'Dec']]){
      const x=graphX(i);
      ink(c,[[x,194],[x,461]],i===52?'#b79485':'#eadfd6',1);
      c.fillText(label,x,489);
    }
    c.restore();
  }
  function drawSeries(v){
    c.clearRect(0,0,720,576);
    axes(v,1);
    const color=hue(v);
    const path=new Path2D();
    for(let i=0;i<104;i++)path.lineTo(graphX(i),graphY(v,i));
    c.lineWidth=2.55;c.strokeStyle=color;c.stroke(path);
    path.lineTo(682,456);path.lineTo(86,456);path.closePath();
    const area=c.createLinearGradient(0,194,0,456);
    area.addColorStop(0,color+'4c');area.addColorStop(1,color+'03');
    c.fillStyle=area;c.fill(path);
    const x=graphX(index),y=graphY(v,index);
    c.setLineDash([4,4]);ink(c,[[x,180],[x,456]],color,1.3);c.setLineDash([]);
    dot(c,x,y,17,color+'26');pin(c,x,y,7,color);
  }
  function morph(from,to,t) {
    c.clearRect(0,0,720,576);
    const a=cos(state.yaw),b=sin(state.yaw),ct=cos(state.pitch),st=sin(state.pitch);
    const flat=from===0?t:to===0?1-t:1;
    axes(to||from,flat*flat);
    const count=from&&to?1:26;
    for(let k=0;k<count;k++){
      const ring=layers[round(k*rows/25)];
      c.beginPath();
      for(let j=0;j<104;j++){
        const [x,y,z]=ring[round(j*cols/103)];
        const sx=cx+a*x-b*y,sy=cy+(b*x+a*y)*st-z*ct;
        const start=from?graphY(from,j):sy,end=to?graphY(to,j):sy;
        const offset=sin(PI*t)*sin(j*.077+2*k/count)*27;
        c.lineTo(sx+(graphX(j)-sx)*flat,start+(end-start)*t+offset);
      }
      if (count>1) {
        c.globalAlpha=(1-flat)*.93;
        c.fillStyle=paper;c.fill();
      }
      c.strokeStyle=k%3===0?hue(to||from):'#9f503f';
      c.globalAlpha=count===1?1:.34+.5*k/count;
      c.lineWidth=count===1?2.7:1.25;
      c.stroke();
    }
    c.globalAlpha=1;
  }
  function finishView(){
    cancelAnimationFrame(transition);transition=0;
    if(view)drawSeries(view);
    else {lastYaw=undefined;render()}
  }
  function select(v){
    if(v===view)return;
    const from=view;
    if(drag && summit.hasPointerCapture(drag.id))summit.releasePointerCapture(drag.id);
    summit.classList.remove('dragging');
    window.gsap?.killTweensOf(state);drag=null;moving=false;
    cancelAnimationFrame(frame);frame=0;cancelAnimationFrame(transition);
    if(summit.width!==1440){summit.width=1440;summit.height=1152;c.scale(2,2)}
    view=v;
    choices.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(v===i)));
    panel.classList.toggle('exploring',!!v);
    panel.querySelector('.fig-no span').textContent='0'+(v+1);
    hint.textContent=v?(v===1?'Weekly rainfall · mm':'Weekly dengue cases'):'Drag to rotate';
    readout.hidden=pick.hidden=!v;
    summit.tabIndex=v?-1:0;
    summit.setAttribute('aria-label',v?hint.textContent+' in synthetic data. Use the slider to inspect each week.':'Mountain model. Drag or use arrow keys to rotate. Home resets the view.');
    update();
    if(reduce.matches)return finishView();
    let start;
    function tick(now){
      start??=now;
      const p=min(1,(now-start)/790);
      if(p===1 || document.hidden || reduce.matches)return finishView();
      morph(from,v,p*p*(3-2*p));
      transition=requestAnimationFrame(tick);
    }
    transition=requestAnimationFrame(tick);
  }
  choices.forEach((button,i)=>button.onclick=()=>select(i));
  pick.oninput=()=>{index=Number(pick.value);update();finishView()};
  function inspect(e){
    if(!view||transition)return;
    const b=summit.getBoundingClientRect();
    const i=max(0,min(103,round(((e.clientX-b.left)/b.width*720-86)*103/596)));
    if(index!==i){index=i;update();refresh()}
  }
  summit.addEventListener('pointermove',inspect);
  summit.addEventListener('pointerdown',inspect);
  reduce.addEventListener('change',()=>{if(transition)finishView()});
  function render() {
    frame = 0;
    if (view) { if(!transition)drawSeries(view);return; }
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
    if(transition)finishView();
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
    if (view) return;
    if (transition) finishView();
    if (!e.isPrimary || e.button !== 0) return;
    window.gsap?.killTweensOf(state);
    drag = { x: e.clientX, y: e.clientY, yaw: state.yaw, pitch: state.pitch, id: e.pointerId, width: summit.clientWidth };
    summit.setPointerCapture(e.pointerId);
    summit.classList.add('dragging');
  });
  summit.addEventListener('pointermove', (e) => {
    if(view)return;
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
    if(view)return;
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
    .querySelectorAll('[data-turn]')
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
          if (!e.isIntersecting) {
            gsap.killTweensOf(state, 'n');
            if (transition) finishView();
          }
          if (e.isIntersecting && !reduce.matches && !drag && !view) {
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
    const line = (pts, ...style) => ink(g, pts, ...style);
    let paint;
    if (kind < 2) {
      const dots = new Path2D();
      for (let i = 0; i < 24; i++) {
        for (let j = 0; j < 12; j++) {
          dots.moveTo(i * 24 + 18.1, j * 23 + 12);
          dots.arc(i * 24 + 17, j * 23 + 12, 1.1, 0, tau);
        }
      }
      function grid() {
        g.fillStyle = '#d6c8c4';
        g.fill(dots);
      }
      if (kind === 0) {
        grid();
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
        const edges = [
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
        ];
        for (const [a, b] of edges) line([pts[a], pts[b]], red, 1.6);
        for (const pt of pts) pin(g, ...pt, 6);

        const map = el.cloneNode();
        map.getContext('2d').drawImage(el, 0, 0);
        const route = [0, 1, 3, 4, 6, 7, 8, 2, 0].map(i => pts[i]);
        paint = (t, strength) => {
          g.drawImage(map, 0, 0, 600, 275);
          if (!strength) return;
          const step = t * (route.length - 1);
          const i = min(Math.floor(step), route.length - 2);
          const [x, y] = route[i].map((v, axis) => v + (route[i + 1][axis] - v) * (step - i));
          g.globalAlpha = strength;
          line([...route.slice(0, i + 1), [x, y]], '#dc4925', 3);
          dot(g, x, y, 21, 'rgba(190,45,22,.13)');
          ring(g, x, y, 14, red, 1);
          pin(g, x, y, 7);
          g.globalAlpha = 1;
        };
      } else {
        paint = (t, strength) => {
          grid();
          for (let j = 8; j >= 0; j--) {
            const lift = strength * (1 - j / 8);
            const y = 96 + j * 11 - 14 * lift;
            const x = 52 * lift * (2 * t - 1);
            g.save();
            g.translate(x, y);
            g.rotate((t - .5) * .12 * lift);
            const edge = [[72, 0], [302, -79], [523, 0], [292, 74], [72, 0]];
            line(edge, j ? '#a78178' : red, 1.4, paper);
            if (!j) {
              for (let i = 0; i < 7; i++) {
                line([[161 + 19 * i, -1 + 6 * i], [313 + 19 * i, -52 + 6 * i]], '#8e3936', 1.7);
              }
            }
            g.restore();
          }
        };
      }
    } else {
      const waves = Array.from({ length: 25 }, (_, j) => {
        const path = new Path2D();
        const point = u => [u * 540 + 3, 133 + 89 * sin(u * 6.5 + j * .09)];
        for (let i = 0; i <= 120; i++) path.lineTo(...point(i / 120));
        return { path, point };
      });
      paint = (t, strength) => {
        for (const [i, curve] of waves.entries()) {
          g.save();
          const phase = i / (waves.length - 1);
          const offset = strength * sin(t * tau - phase * PI);
          g.translate(12 * strength + offset * 11, offset * 22);
          g.strokeStyle = '#a4473b';
          g.lineWidth = .96;
          g.stroke(curve.path);
          if (strength && i % 6 === 0) {
            g.globalAlpha = strength;
            pin(g, ...curve.point(t), 3);
          }
          g.restore();
        }
      };
    }

    const cursor = { t: 0, strength: 0 };
    function render() {
      g.clearRect(0, 0, 600, 275);
      paint(cursor.t, cursor.strength);
    }
    if (kind !== 0) render();
    const gsap = window.gsap;
    if (!gsap) return;
    let tween;
    function rest() {
      tween?.kill();
      if (!cursor.strength) return;
      cursor.strength = 0;
      render();
    }
    function enter() {
      if (reduce.matches || document.hidden) return;
      tween?.kill();
      tween = gsap.timeline({ onUpdate: render })
        .fromTo(cursor, { t: 0 }, { t: 1, duration: 2.1, ease: 'power1.inOut' })
        .to(cursor, { strength: 1, duration: .48 }, 0)
        .to(cursor, { strength: 0, duration: .58 }, 1.52);
    }
    function follow(event) {
      if (reduce.matches || document.hidden || event.pointerType === 'touch') return;
      const box = el.getBoundingClientRect();
      const t = max(0, min(1, (event.clientX - box.left) / box.width));
      tween?.kill();
      tween = gsap.to(cursor, { t, strength: 1, duration: .38, ease: 'power2.out', onUpdate: render });
    }
    el.addEventListener('pointermove', follow, { passive: true });
    el.addEventListener('pointerleave', () => {
      if (reduce.matches || !cursor.strength) return;
      tween?.kill();
      tween = gsap.to(cursor, { strength: 0, duration: .4, onUpdate: render });
    });
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enter(); });
    el.closest('section').querySelector('.btn')?.addEventListener('focus', enter);
    el.dispatchEvent(new CustomEvent('bromo:plate', { bubbles: true, detail: { enter, rest } }));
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
