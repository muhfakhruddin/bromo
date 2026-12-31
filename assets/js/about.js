(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const { gsap } = window;
  const explorer = document.querySelector('.focus-areas');
  const entries = [...explorer.querySelectorAll('.focus-entry')];
  const options = document.createElement('div');
  options.className = 'focus-options';
  options.setAttribute('role', 'group');
  options.setAttribute('aria-label', 'Choose a research focus');
  const stage = document.createElement('div');
  stage.className = 'focus-stage';
  stage.id = 'focus-detail';
  stage.setAttribute('aria-live', 'polite');
  const plot = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  plot.setAttribute('class', 'focus-plot');
  plot.setAttribute('viewBox', '0 0 480 220');
  plot.setAttribute('aria-hidden', 'true');
  stage.append(plot);

  const choices = entries.map(entry => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'focus-area';
    button.setAttribute('aria-controls', stage.id);
    const label = entry.querySelector('.model-placeholder-label');
    const name = document.createElement('span');
    name.className = label.className;
    name.textContent = label.textContent.trim();
    label.remove();
    button.id = entry.id;
    entry.removeAttribute('id');
    button.append(entry.querySelector('svg'), name);
    options.append(button);
    stage.append(entry);
    button.addEventListener('click', () => {
      select(entry);
      if (location.hash.startsWith('#focus-')) history.replaceState(null, '', '#' + button.id);
    });
    return button;
  });
  explorer.append(options, stage);
  explorer.classList.add('interactive');

  let active, drawing;
  function diagram(id) {
    const { sin, cos, exp, PI } = Math;
    function shape(tag, attrs) {
      const node = document.createElementNS(plot.namespaceURI, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      plot.append(node);
    }
    function curve(fn, emphasis = false) {
      const points = Array.from({ length: 81 }, (_, i) =>
        fn(i / 80).map(x => x.toFixed(1)).join(','));
      shape('path', {
        d: 'M' + points.join('L'), fill: 'none', pathLength: 1,
        stroke: emphasis ? 'currentColor' : '#b66452',
        'stroke-width': emphasis ? 2.6 : 1, opacity: emphasis ? 1 : .66
      });
    }
    function point(x, y, r = 4) {
      shape('circle', { cx: x, cy: y, r, fill: 'currentColor', stroke: '#fffaf6', 'stroke-width': 1.4 });
    }
    plot.replaceChildren();
    if (id === 'focus-modeling') {
      const wave = (t, k) => [12 + 456 * t, 112 + 76 * sin(t * PI * 3.3 + k * .055) * cos(k * .033)];
      for (let k = -12; k <= 12; k++) curve(t => wave(t, k), k === 0);
      for (const t of [.15, .31, .46, .61, .76, .91]) point(...wave(t, 0), 5);
    } else if (id === 'focus-data') {
      const trend = t => 159 - 94 * t + 25 * sin(t * 12);
      curve(t => [16 + t * 448, trend(t)], true);
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        point(16 + t * 448, trend(t) + 28 * sin(i * 11) + 16 * cos(i * 7), 3 + i % 3);
      }
    } else if (id === 'focus-computation') {
      const surface = (x, y) => [240 + (x - y) * 216,
        63 + (x + y) * 70 - 120 * exp(-17 * ((x - .45) ** 2 + (y - .43) ** 2))];
      for (let i = 0; i <= 26; i++) {
        curve(t => surface(t, i / 26), i === 11);
        curve(t => surface(i / 26, t), i === 12);
      }
    } else {
      for (let i = 1; i <= 14; i++) {
        const r = i / 14;
        curve(t => [233 + 205 * r * cos(2 * PI * t) + r * 17 * sin(4 * PI * t),
          109 + 86 * r * sin(2 * PI * t) + 22 * r * cos(2 * PI * t)], i === 1);
      }
      const path = t => [54 + 179 * t, 62 + t * 47 + 45 * sin(t * 2 * PI) * (1 - t)];
      curve(path, true);
      for (const t of [0, .25, .5, .75, 1]) point(...path(t), 5);
    }
  }

  function draw() {
    drawing?.kill();
    if (!gsap || reduced.matches) return;
    drawing = gsap.timeline();
    drawing.fromTo(plot.querySelectorAll('path'), { strokeDasharray: 1, strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: .9, ease: 'power2.inOut', stagger: { amount: .28 } });
    const dots = plot.querySelectorAll('circle');
    if (dots.length) drawing.fromTo(dots, { opacity: 0 },
      { opacity: 1, duration: .24, stagger: { amount: .72 } }, .25);
  }

  function select(entry) {
    if (entry === active) return;
    entries.forEach((item, i) => {
      item.classList.toggle('active', item === entry);
      choices[i].setAttribute('aria-pressed', String(item === entry));
    });
    diagram(choices[entries.indexOf(entry)].id);
    if (active) draw();
    active = entry;
  }

  const fromHash = (hash = location.hash) => entries[choices.findIndex(item => '#' + item.id === hash)];
  select(fromHash() || entries[0]);
  window.addEventListener('hashchange', () => {
    const target = fromHash();
    if (target) select(target);
  });
  document.querySelectorAll('.landscape-points a').forEach(link => {
    const target = fromHash(link.hash);
    if (target) link.addEventListener('click', () => select(target));
  });

  const search = document.querySelector('.team-search');
  const input = search.querySelector('input');
  const institutions = [...document.querySelectorAll('.team-institutions > li')];
  const orbit = document.createElement('div');
  orbit.className = 'institution-orbit';
  orbit.setAttribute('role', 'group');
  orbit.setAttribute('aria-label', 'Filter by institution');
  orbit.innerHTML = '<svg viewBox="0 0 360 206" aria-hidden="true" fill="none"><ellipse cx="180" cy="103" rx="145" ry="76" stroke="#dfcfc3"/></svg>';
  const hub = document.createElement('button');
  hub.type = 'button';
  hub.setAttribute('aria-label', 'Show all institutions');
  const emblem = document.querySelector('.footer-brand img').cloneNode();
  emblem.loading = 'lazy';
  hub.append(emblem);
  hub.onclick = () => { input.value = ''; filterTeam(); };
  orbit.append(hub);
  const caption = document.createElement('p');
  caption.className = 'orbit-caption';
  caption.textContent = 'Select an institution to filter the team.';
  const branches = institutions.map((group, i) => {
    const angle = 2 * Math.PI * i / institutions.length - Math.PI / 2;
    const x = 180 + Math.cos(angle) * 145, y = 103 + Math.sin(angle) * 76;
    const path = document.createElementNS(plot.namespaceURI, 'path');
    path.setAttribute('d', 'M180 103Q' + (180 + (x-180)*.25) + ' ' + y + ' ' + x + ' ' + y);
    orbit.firstElementChild.append(path);
    const node = document.createElement('button');
    const title = group.querySelector('h3');
    node.type = 'button';
    node.title = title.textContent;
    node.setAttribute('aria-label', title.textContent);
    node.style.left = x / 3.6 + '%';
    node.style.top = y / 2.06 + '%';
    node.append(group.querySelector('img').cloneNode());
    node.onclick = () => {
      input.value = node.getAttribute('aria-pressed') === 'true' ? '' : title.dataset.alias || title.textContent;
      filterTeam();
    };
    node.onpointerenter = node.onfocus = () => {
      path.classList.add('lit');
      caption.textContent = node.title;
    };
    node.onpointerleave = node.onblur = () => {
      path.classList.toggle('lit', node.getAttribute('aria-pressed') === 'true');
      caption.textContent = orbit.querySelector('[aria-pressed=true]')?.title || 'Select an institution to filter the team.';
    };
    orbit.append(node);
    return {node, path, group};
  });
  search.after(orbit, caption);
  function filterTeam() {
    const query = input.value.trim().toLowerCase();
    let people = 0, groups = 0;
    for (const group of institutions) {
      const heading = group.querySelector('h3');
      const match = [heading.textContent, heading.dataset.alias || '']
        .some(name => name.toLowerCase().includes(query));
      const members = [...group.querySelectorAll('.team-members li')];
      for (const member of members) {
        member.hidden = !match && !member.textContent.toLowerCase().includes(query);
        if (!member.hidden) people++;
      }
      group.hidden = members.every(member => member.hidden);
      if (!group.hidden) groups++;
    }
    for (const {node, path, group} of branches) {
      const selected = groups === 1 && !group.hidden;
      node.setAttribute('aria-pressed', selected);
      path.classList.toggle('lit', selected);
    }
    caption.textContent = orbit.querySelector('[aria-pressed=true]')?.title || 'Select an institution to filter the team.';
    search.querySelector('[role="status"]').textContent = people
      ? people + (people === 1 ? ' researcher' : ' researchers') + ' · ' +
        groups + (groups === 1 ? ' institution' : ' institutions')
      : 'No results. Try another name or institution.';
  }
  input.addEventListener('input', filterTeam);
  search.hidden = false;
  filterTeam();

  const contact = document.querySelector('.contact-actions');
  const copy = contact.querySelector('button');
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      const message = contact.querySelector('[role="status"]');
      try {
        await navigator.clipboard.writeText(contact.querySelector('a').textContent);
        message.textContent = 'Copied';
      } catch {
        message.textContent = 'Select the email address to copy it.';
      }
    });
  }

  if (!gsap || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) draw();
    else drawing?.progress(1);
  }, { rootMargin: '0px 0px -40px' });
  observer.observe(plot);
  reduced.addEventListener('change', () => drawing?.progress(1));
})();
