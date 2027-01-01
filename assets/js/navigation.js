(() => {
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const worker = new URL('../../status-worker.js', document.currentScript.src);
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(worker).catch(() => {
        console.warn('BROMO offline page unavailable.');
      });
    }, { once: true });
  }

  const nav = document.querySelector('.nav-links');
  const header = nav.closest('.site-header');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'nav-toggle';
  toggle.textContent = 'Menu';
  toggle.setAttribute('aria-controls', nav.id);
  toggle.setAttribute('aria-expanded', 'false');
  nav.before(toggle);

  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  const close = () => toggle.setAttribute('aria-expanded', 'false');

  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(!isOpen()));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen()) {
      close();
      toggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (!header.contains(event.target)) close();
  });
  // A resize event can arrive after the user has already opened the mobile menu.
  const mobile = window.matchMedia('(max-width: 800px)');
  mobile.addEventListener('change', () => {
    if (!mobile.matches) close();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) close();
  });
})();

(() => {
  const root = new URL('../../', document.currentScript.src);
  let delay, expiry, panel;

  function hide() {
    clearTimeout(delay);
    clearTimeout(expiry);
    panel?.remove();
  }

  function show() {
    panel ??= document.createElement('div');
    panel.className = 'loading-view';
    panel.setAttribute('role', 'status');
    panel.innerHTML = `
      <div>
        <svg viewBox="0 0 360 192" aria-hidden="true" fill="none">
          <g stroke="#c7987f" stroke-width=".8">
            <circle cx="180" cy="104" r="85" stroke-dasharray="1 5"/>
            <path d="M180 8v182M40 140h280" stroke-dasharray="3 6"/>
          </g>
          <g class="dawn">
            <circle cx="231" cy="63" r="22" fill="#e79532"/>
            <circle cx="231" cy="63" r="29" stroke="#e79532" stroke-opacity=".45"/>
          </g>
          <g stroke="#96322a" stroke-width="1.2">
            <path fill="#fbf9f5" d="M18 150Q80 134 120 91L144 98L171 60L208 64Q246 120 342 150Z"/>
            ${Array.from({length: 13}, (_, i) => {
              const t = i / 13;
              const x = 172 - 146 * t, y = 63 + 86 * t;
              return `<path d="M${x} ${y}Q164 ${y + 37 * t} ${207 + t * 130} ${y + 2}"/>`;
            }).join('')}
          </g>
          <path class="ascent" pathLength="1" stroke="#ae211b" stroke-width="3"
            d="M26 159Q100 163 145 137T210 106L231 63"/>
          <g fill="#a51f24" stroke="#fbf9f5" stroke-width="2">
            <circle cx="77" cy="158" r="5"/><circle cx="145" cy="137" r="5"/>
            <circle cx="210" cy="106" r="5"/>
          </g>
        </svg>
        <strong>BROMO</strong>
        <span>Loading…</span>
      </div>`;
    document.body.append(panel);
    expiry = setTimeout(hide, 8000);
  }

  const key = 'bromo-artwork';
  const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
  const main = document.querySelector('main');
  const artwork = document.querySelector('.research-figure > img');
  function arrive() {
    try {
      const cached = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      if (!cached || !motionAllowed.matches || location.hash || !main) return;
      const { path, time, rect } = JSON.parse(cached);
      if (location.pathname !== path || Date.now() - time > 3500) return;
      main.classList.add('arriving');
      main.addEventListener('animationend', event => {
        if (event.animationName === 'page-in') main.classList.remove('arriving');
      });
      if (!rect || !artwork?.animate) return;
      const box = artwork.getBoundingClientRect();
      if (!box.width || box.top > innerHeight) return;
      const scale = Math.min(1.5, Math.max(.55, rect.width / box.width));
      const dx = rect.x - box.x + (rect.width - box.width) / 2;
      const dy = rect.y - box.y + (rect.height - box.height) / 2;
      artwork.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')' },
        { transform: 'none' }
      ], { duration:520, easing:'cubic-bezier(.2,.76,.2,1)' });
    } catch { /* Storage can be unavailable in private browsing. */ }
  }
  arrive();
  window.addEventListener('pagehide', () => main?.classList.remove('arriving'));

  function waitForPage() {
    hide();
    delay = setTimeout(show, 500);
  }

  window.addEventListener('click', event => {
    if (panel?.contains(event.target)) {
      hide();
      return;
    }
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.hasAttribute('download') ||
        (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) ||
        url.pathname === location.pathname || !/(?:\/|\.html)$/.test(url.pathname)) return;
    if (motionAllowed.matches && !url.hash) {
      const rect = link.matches('.product-card') ? link.querySelector('img')?.getBoundingClientRect() : null;
      try {
        sessionStorage.setItem(key, JSON.stringify({ path:url.pathname, time:Date.now(), rect }));
      } catch { /* Navigation still works without storage. */ }
    }
    waitForPage();
  });
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', hide);
  window.addEventListener('keydown', hide);
  window.addEventListener('pointerdown', () => {
    if (!panel?.isConnected) hide();
  });
})();

(() => {
  if (location.origin !== 'https://muhfakhruddin.github.io' ||
      !location.pathname.startsWith('/bromo/') || location.pathname==='/bromo/vector-web.html') return;

  const beacon = document.createElement('script');
  beacon.type = 'module';
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.dataset.cfBeacon = JSON.stringify({ token: '65ed3c2e76304097a3ab62ca8cf01c15' });
  document.body.append(beacon);
})();
