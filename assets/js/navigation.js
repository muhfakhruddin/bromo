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
