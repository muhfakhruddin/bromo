(() => {
  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.2,.75,.22,1)';
  const running = new Set();
  let observer;

  function play(element, frames, duration, delay = 0) {
    const animation = element.animate(frames, { duration, delay, easing: ease, fill: 'backwards' });
    running.add(animation);
    animation.onfinish = animation.oncancel = () => running.delete(animation);
  }

  function enter(element, delay = 0) {
    if (!element || element.matches(':focus-within, :target') || element.closest(':target:not(main)')) return;
    play(element, [
      { translate: '0 12px' },
      { translate: '0 0' }
    ], 480, delay);
  }

  function drawNetwork(network) {
    for (const line of network.querySelectorAll('g path')) {
      const length = line.getTotalLength();
      play(line, [
        { strokeDasharray: String(length), strokeDashoffset: length },
        { strokeDasharray: String(length), strokeDashoffset: 0 }
      ], 1250);
    }
    network.querySelectorAll('circle').forEach((dot, i) =>
      play(dot, [{ opacity: 0 }, { opacity: 1 }], 340, i * 72));
  }

  function reveal(element) {
    if (element.matches('.about-trace')) return trace?.start();
    if (element.matches('.about-network')) return drawNetwork(element);
    if (element.matches('.model-step')) {
      element.parentElement.classList.add('motion-draw');
      return;
    }

    if (element.matches('.vector-dashboard-section, .model-section, .about-section, .approaches-section, .products-section')) {
      enter(element.querySelector('h2, .vector-dashboard-title'), 45);
      return;
    }
    const peers = [...element.parentElement.children];
    const index = peers.indexOf(element);
    const inRow = index > 0 && peers[index - 1].offsetTop === element.offsetTop;
    enter(element, inRow ? Math.min(index, 3) * 70 : 0);
  }

  // Decorative curve in the original 768 x 512 illustration, never a data series.
  function landscapeTrace() {
    const image = document.querySelector('.about-landscape');
    const svg = document.querySelector('.about-trace');
    if (!svg || !image) return;
    const line = svg.querySelector('path');
    const point = svg.querySelector('g');
    const length = line.getTotalLength();
    const samples = Array.from({ length: 201 }, (_, i) => line.getPointAtLength(length * i / 200));
    let frame, progress = 0, target = 0;

    function render(fraction) {
      const p = line.getPointAtLength(fraction * length);
      point.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')');
      line.setAttribute('stroke-dashoffset', (1 - fraction) * length);
    }

    function follow() {
      progress += (target - progress) * .2;
      render(progress);
      frame = Math.abs(target - progress) > .001 ? requestAnimationFrame(follow) : 0;
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      svg.setAttribute('opacity', '0');
    }

    function start() {
      if (reduce.matches || !image.naturalWidth) return;
      reset();
      progress = 0;
      const begin = performance.now();
      function advance(now) {
        progress = Math.min(1, Math.max(0, (now - begin) / 1800));
        render(progress);
        svg.setAttribute('opacity', Math.min(1, progress * 10, (1 - progress) * 6));
        frame = progress < 1 ? requestAnimationFrame(advance) : 0;
      }
      frame = requestAnimationFrame(advance);
    }

    line.setAttribute('stroke-dasharray', length);
    image.addEventListener('pointermove', event => {
      if (reduce.matches || event.pointerType === 'touch' || !image.naturalWidth) return;
      const rect = image.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width * 768;
      const index = samples.findIndex(p => p.x >= x);
      target = index < 0 ? 1 : index / 200;
      if (svg.getAttribute('opacity') === '0') progress = target;
      cancelAnimationFrame(frame);
      svg.setAttribute('opacity', '1');
      frame = requestAnimationFrame(follow);
    });
    image.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch') reset();
    });
    image.addEventListener('pointerup', event => {
      if (event.pointerType === 'touch') start();
    });
    return { start, reset };
  }

  // Recreate the previous underline locally. Navigation never waits for an effect.
  function alignMenu() {
    if (!document.referrer || reduce.matches || innerWidth <= 800) return;
    const from = new URL(document.referrer);
    if (from.origin !== location.origin) return;
    const links = [...document.querySelectorAll('.nav-links a')];
    const previous = links.find(link => link.pathname === from.pathname);
    const current = links.find(link => link.hasAttribute('aria-current'));
    if (!previous || !current || current === previous || !current.offsetWidth) return;
    current.style.setProperty('--from-x', previous.getBoundingClientRect().left - current.getBoundingClientRect().left + 'px');
    current.style.setProperty('--from-width', previous.offsetWidth / current.offsetWidth);
    current.classList.add('motion-arrive');
  }

  alignMenu();
  const trace = landscapeTrace();
  function init() {
    observer?.disconnect();
    trace?.reset();
    running.forEach(animation => animation.cancel());
    if (reduce.matches || document.hidden) return;

    if (!location.hash && scrollY < 10) {
      const hero = document.querySelector('main > section:first-child');
      hero.querySelectorAll('.hero-eyebrow, .product-breadcrumb, h1, .hero-subtitle, .hero-description, .product-detail-lead, .hero-actions, .products-intro')
        .forEach((element, i) => enter(element, i * 65));
    }

    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (entry.boundingClientRect.bottom > 76) reveal(entry.target);
      }
    }, { rootMargin: '-76px 0px -6% 0px' });

    document.querySelectorAll([
      'main > section:not(:first-child)', '.model-step', '.product-card',
      '.approach-card', '.focus-area', '.team-institutions > li',
      '.about-network', '.contact-details', '.lead-person img'
    ].join(',')).forEach(element => observer.observe(element));
    const image = document.querySelector('.about-landscape');
    if (image && trace) {
      const watch = () => {
        if (!reduce.matches) observer.observe(document.querySelector('.about-trace'));
      };
      if (image.complete) watch();
      else image.addEventListener('load', watch, { once: true });
    }
  }

  // Keep each interactive effect local and let touch scrolling pass through.
  function animateIcon(card) {
    const icon = card.querySelector('.about-icon');
    if (!icon) return;
    const stroke = icon.querySelector('path:not([stroke-dasharray]):not([fill])');
    if (stroke) {
      const length = stroke.getTotalLength();
      play(stroke, [
        { strokeDasharray: String(length), strokeDashoffset: length },
        { strokeDasharray: String(length), strokeDashoffset: 0 }
      ], 680);
    }
    icon.querySelectorAll('circle').forEach((dot, i) => {
      play(dot, [{ scale: '.35' }, { scale: '1.25', offset: .65 }, { scale: '1' }], 420, i * 85);
    });
  }

  function illuminate(element) {
    const hero = element.matches('.hero');
    let frame, timer;
    function move(event) {
      if (reduce.matches || event.pointerType === 'touch' && event.type !== 'pointerdown') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = element.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        if (hero) {
          element.style.setProperty('--orbit-x', (x / box.width - .5) * 50 + 'px');
          element.style.setProperty('--orbit-y', (y / box.height - .5) * 40 + 'px');
        } else {
          element.style.setProperty('--spot-x', x + 'px');
          element.style.setProperty('--spot-y', y + 'px');
          element.classList.add('motion-lit');
        }
      });
    }
    function clear() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      element.classList.remove('motion-lit');
      element.style.removeProperty('--orbit-x');
      element.style.removeProperty('--orbit-y');
    }
    element.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch' || reduce.matches) return;
      move(event);
      animateIcon(element);
    });
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch') clear();
    });
    element.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || reduce.matches || hero) return;
      clear();
      move(event);
      animateIcon(element);
      timer = setTimeout(clear, 520);
    });
    element.addEventListener('pointercancel', clear);
    reduce.addEventListener('change', clear);
  }

  document.querySelectorAll('.hero, .focus-area, .product-card, .approach-link').forEach(illuminate);

  // Highlight only edges already present in the collaboration illustration.
  const network = document.querySelector('.about-network');
  if (network) {
    const nodes = [...network.querySelectorAll('circle')];
    const edges = [[0,1],[0,2],[0,4],[1,2],[1,3],[2,3],[2,4],[2,5],[3,4],
      [3,5],[3,6],[4,5],[4,6],[4,8],[5,6],[5,7],[6,7],[6,8],[7,8]];
    const overlay = document.createElementNS(network.namespaceURI, 'path');
    overlay.setAttribute('stroke', '#fff');
    overlay.setAttribute('stroke-width', '2');
    overlay.setAttribute('pointer-events', 'none');
    network.insertBefore(overlay, network.lastElementChild);
    let selected = -1;
    function clear() {
      selected = -1;
      overlay.removeAttribute('d');
    }
    network.addEventListener('pointermove', event => {
      if (reduce.matches || event.pointerType === 'touch') return;
      const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(network.getScreenCTM().inverse());
      const distances = nodes.map(n => Math.hypot(n.cx.baseVal.value - position.x, n.cy.baseVal.value - position.y));
      const nearest = distances.indexOf(Math.min(...distances));
      if (nearest === selected) return;
      selected = nearest;
      const point = i => nodes[i].getAttribute('cx') + ' ' + nodes[i].getAttribute('cy');
      const lines = edges.filter(pair => pair.includes(nearest));
      overlay.setAttribute('d', lines.map(([a,b]) => 'M' + point(a) + 'L' + point(b)).join(''));
      play(overlay, [{ opacity: .1 }, { opacity: .9 }], 240);
      play(nodes[nearest], [{ scale: 1 }, { scale: 1.9 }, { scale: 1 }], 510);
    });
    network.addEventListener('pointerleave', clear);
    reduce.addEventListener('change', clear);
  }

  const dashboard = document.querySelector('.vector-dashboard-section');
  dashboard?.addEventListener('change', event => {
    if (reduce.matches || !event.target.matches('select')) return;
    dashboard.querySelectorAll('.vector-stat-value').forEach(value =>
      play(value, [{ color: '#a61919' }, { color: '#171414' }], 400));
  });

  document.addEventListener('focusin', event => {
    for (const animation of running) {
      if (animation.effect.target.contains(event.target)) animation.cancel();
    }
  });
  reduce.addEventListener('change', init);
  if (document.hidden) {
    document.addEventListener('visibilitychange', init, { once: true });
  } else init();
})();
