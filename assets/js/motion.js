(() => {
  const terrain = document.querySelector('.terrain[hidden]');
  if (terrain) {
    document.addEventListener('DOMContentLoaded', () => {
      if (terrain.hidden && !terrain.hasAttribute('aria-busy')) terrain.classList.add('unavailable');
    }, { once: true });
  }

  if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

  const { gsap } = window;
  if (!gsap) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.2,.75,.22,1)';
  const running = new Set();
  let entrance, exit;
  const timelines = new Map();

  function sequence(element) {
    const timeline = gsap.timeline({
      defaults: { ease: 'power2.out' },
      onComplete: () => timelines.delete(element)
    });
    timelines.set(element, timeline);
    return timeline;
  }

  function play(element, frames, duration, delay = 0) {
    if (reduce.matches || document.hidden || performance.now() < skipUntil) return;
    const animation = element.animate(frames, { duration, delay, easing: ease, fill: 'backwards' });
    running.add(animation);
    animation.onfinish = animation.oncancel = () => running.delete(animation);
  }

  const plates = new Map();
  document.addEventListener('bromo:plate', ({ target, detail }) => {
    plates.set(target, detail);
    if (!reduce.matches && !document.hidden) entrance?.observe(target);
  });

  function drawPlate(canvas) {
    const draw = plates.get(canvas);
    const timeline = sequence(canvas);
    const state = { progress: 0 };
    timeline.to(state, {
      progress: 1, duration: 1.4, ease: 'sine.inOut',
      onUpdate: () => draw(state.progress)
    });
  }

  function lift(element, distance, delay = 0) {
    play(element, [{ translate: '0 ' + distance + 'px' }, { translate: '0 0' }], 620, delay);
  }

  function revealTitle(title) {
    const hero = title.matches('h1');
    const label = title.previousElementSibling;
    if (label?.matches('.hero-eyebrow, .section-label, .product-code, .climate-label')) {
      play(label, [{ translate: '-20px 0' }, { translate: '0 0' }], 480);
    }
    if (hero) lift(title, 32);
    else play(title, [
      { translate: '0 24px', clipPath: 'inset(-10% -5% 76% -5%)' },
      { translate: '0 0', clipPath: 'inset(-10% -5% -12% -5%)' }
    ], 640);
    if (!hero) return;

    const support = title.closest('section').querySelectorAll(
      '.hero-subtitle, .hero-description, .product-detail-lead, .products-intro'
    );
    support.forEach((el, i) => lift(el, 22, 90 + i * 85));
    const tags = title.closest('.product-detail-hero')?.querySelectorAll('.product-tags .product-tag');
    tags?.forEach((el, i) => lift(el, 15, 140 + i * 55));
  }

  function revealFigure(figure, delay = 0) {
    play(figure, [
      { clipPath: 'inset(0 100% 0 0)' },
      { clipPath: 'inset(0 0% 0 0)' }
    ], 950, delay);
  }

  function drawNetwork(network) {
    const timeline = sequence(network);
    for (const line of network.querySelectorAll('g path')) {
      const length = line.getTotalLength();
      timeline.fromTo(line,
        { strokeDasharray: length, strokeDashoffset: length },
        { strokeDashoffset: 0, duration: 1.25, clearProps: 'strokeDasharray,strokeDashoffset' }, 0);
    }
    timeline.from(network.querySelectorAll('circle'), {
      opacity: 0, duration: .34, stagger: .072, clearProps: 'opacity'
    }, .08);
  }

  function reveal(element) {
    if (element.matches(':focus-within, :target') || element.closest(':target:not(main)')) return;
    if (element.matches('.about-trace')) return trace?.start();
    if (element.matches('.about-network')) return drawNetwork(element);
    if (element.matches('.model-step')) {
      element.parentElement.classList.add('motion-draw');
      return;
    }

    if (plates.has(element)) return drawPlate(element);
    if (element.matches('h1, h2')) return revealTitle(element);
    if (element.matches('.library-cover > img, .research-figure > img, .atlas-chart')) {
      play(element, [
        { translate: '0 20px', scale: '.96' },
        { translate: '0 0', scale: '1' }
      ], 850);
      return;
    }

    if (element.matches('.model-placeholder, .paper')) {
      element.classList.add('motion-draw');
      const label = element.querySelector('.model-placeholder-label');
      if (label) lift(label, 14);
      return;
    }

    if (element.matches('.contact-details')) return animateIcon(element);
    if (element.matches('.lead-person img, .team-institutions > li')) return lift(element, 20);

    const previous = element.previousElementSibling;
    const delay = previous && previous.offsetTop === element.offsetTop
      ? Math.min([...element.parentElement.children].indexOf(element), 3) * 100 : 0;
    if (element.matches('.product-card')) {
      element.classList.add('motion-draw');
      return;
    }
    const art = element.querySelector('.method-art');
    if (art) return revealFigure(art, delay);
    if (element.matches('.focus-area')) {
      const icon = element.querySelector('.about-icon');
      if (icon) sequence(element).from(icon, {
        y: 22, duration: .64, clearProps: 'transform'
      }, delay / 1000);
      animateIcon(element);
      return;
    }
    lift(element, 22, delay);
  }

  // Coordinates follow the decorative illustration.
  function landscapeTrace() {
    const image = document.querySelector('.about-landscape');
    const svg = document.querySelector('.about-trace');
    if (!svg || !image) return;
    const line = svg.querySelector('path');
    const point = svg.querySelector('g');
    const length = line.getTotalLength();
    let samples;
    const marker = { progress: 0 };
    let tween;

    function render(fraction) {
      const p = line.getPointAtLength(fraction * length);
      point.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')');
      line.setAttribute('stroke-dashoffset', (1 - fraction) * length);
    }

    function reset() {
      tween?.kill();
      svg.setAttribute('opacity', '0');
    }

    function start() {
      if (reduce.matches || !image.naturalWidth) return;
      reset();
      marker.progress = 0;
      tween = gsap.to(marker, {
        progress: 1, duration: 1.8, ease: 'power1.inOut',
        onUpdate() {
          render(marker.progress);
          svg.setAttribute('opacity', Math.min(1, this.time() / .18, (1.8 - this.time()) / .3));
        }
      });
    }

    line.setAttribute('stroke-dasharray', length);
    image.addEventListener('pointermove', event => {
      if (reduce.matches || event.pointerType === 'touch' || !image.naturalWidth ||
          performance.now() < skipUntil) return;
      const rect = image.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width * 768;
      samples ??= Array.from({ length: 201 }, (_, i) => line.getPointAtLength(length * i / 200).x);
      const index = samples.findIndex(px => px >= x);
      const target = index < 0 ? 1 : index / 200;
      tween?.kill();
      if (svg.getAttribute('opacity') === '0') marker.progress = target;
      svg.setAttribute('opacity', '1');
      tween = gsap.to(marker, {
        progress: target, duration: .25, ease: 'power2.out',
        onUpdate: () => render(marker.progress)
      });
    });
    image.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch') reset();
    });
    image.addEventListener('pointerup', event => {
      if (event.pointerType === 'touch') start();
    });
    return { start, reset };
  }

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
  let lastY = scrollY, lastTime = -Infinity, direction = 0, skipUntil = 0;

  function pauseReveals(now) {
    if (now >= skipUntil || document.hidden) {
      timelines.forEach(timeline => timeline.progress(1));
      running.forEach(animation => animation.cancel());
      document.querySelectorAll('.product-card.motion-draw').forEach(el => el.classList.remove('motion-draw'));
      trace?.reset();
    }
    skipUntil = now + 180;
  }

  // Leave overscroll and direction changes on the browser's native input path.
  let nearEnd = false;
  const end = document.querySelector('.footer-copyright');
  if (end) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || nearEnd) pauseReveals(performance.now());
      nearEnd = entry.isIntersecting;
    }).observe(end);
  }

  window.addEventListener('scroll', () => {
    const now = performance.now();
    const delta = scrollY - lastY;
    const elapsed = now - lastTime;
    if (nearEnd || (Math.sign(delta) === direction && elapsed < 120 &&
        Math.abs(delta) > Math.max(32, elapsed * 2))) {
      pauseReveals(now);
    }
    lastY = scrollY;
    lastTime = now;
    direction = Math.sign(delta);
  }, { passive: true });

  function init() {
    entrance?.disconnect();
    exit?.disconnect();
    entrance = exit = null;
    document.querySelectorAll('.motion-draw').forEach(el => el.classList.remove('motion-draw'));
    trace?.reset();
    running.forEach(animation => animation.cancel());
    timelines.forEach(timeline => timeline.progress(1));
    timelines.clear();
    if (reduce.matches || document.hidden) return;

    // Keep the entry margin larger than the vertical travel to avoid edge flicker.
    const header = document.querySelector('.site-header').offsetHeight;
    entrance = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        entrance.unobserve(target);
        exit.observe(target);
        if (performance.now() >= skipUntil && !document.hidden) reveal(target);
      }
    }, { rootMargin: `-${header + 44}px 0px -44px 0px` });
    exit = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) continue;
        exit.unobserve(target);
        timelines.get(target)?.progress(1);
        for (const animation of running) {
          if (target.contains(animation.effect.target)) animation.cancel();
        }
        target.classList.remove('motion-draw');
        if (target.matches('.model-step')) target.parentElement.classList.remove('motion-draw');
        if (target.matches('.about-trace')) trace.reset();
        entrance.observe(target);
      }
    }, { rootMargin: `-${header}px 0px 0px 0px` });

    document.querySelectorAll([
      'main h1', 'main > section:not(:first-child) h2', '.paper-group h2', '.paper', '.model-placeholder',
      '.library-cover > img', '.research-figure > img', '.atlas-chart', '.model-step', '.product-card',
      '.approach-card', '.focus-area', '.team-institutions > li',
      '.about-network', '.contact-details', '.lead-person img'
    ].join(',')).forEach(element => entrance.observe(element));
    plates.forEach((_, canvas) => entrance.observe(canvas));
    const image = document.querySelector('.about-landscape');
    if (image && trace) {
      const watch = () => {
        if (!reduce.matches) entrance.observe(document.querySelector('.about-trace'));
      };
      if (image.complete) watch();
      else image.addEventListener('load', watch, { once: true });
    }
  }

  function animateIcon(card) {
    const icon = card.querySelector('.about-icon');
    if (!icon) return;
    for (const animation of running) {
      if (icon.contains(animation.effect.target)) animation.cancel();
    }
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
    let frame, timer;
    function move(event) {
      if (reduce.matches || performance.now() < skipUntil || frame ||
          event.pointerType === 'touch' && event.type !== 'pointerdown') return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = element.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        element.style.setProperty('--spot-x', x + 'px');
        element.style.setProperty('--spot-y', y + 'px');
        element.classList.add('motion-lit');
      });
    }
    function clear() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      frame = 0;
      element.classList.remove('motion-lit');
    }
    element.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch' || reduce.matches || performance.now() < skipUntil) return;
      move(event);
      animateIcon(element);
    });
    element.addEventListener('pointermove', move, { passive: true });
    element.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'touch') clear();
    });
    element.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'touch' || reduce.matches) return;
      clear();
      move(event);
      animateIcon(element);
      timer = setTimeout(clear, 520);
    });
    element.addEventListener('pointercancel', clear);
    reduce.addEventListener('change', clear);
  }

  document.querySelectorAll('.focus-area, .product-card, .approach-card').forEach(illuminate);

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
      if (reduce.matches || event.pointerType === 'touch' || performance.now() < skipUntil) return;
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
    for (const timeline of timelines.values()) {
      if (timeline.getChildren().some(tween => tween.targets().some(el => el.contains?.(event.target)))) {
        timeline.progress(1);
      }
    }
    for (const animation of running) {
      if (animation.effect.target.contains(event.target) || event.target.contains(animation.effect.target)) animation.cancel();
    }
  });
  reduce.addEventListener('change', init);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseReveals(performance.now());
    else if (!entrance) init();
  });
  init();
})();
