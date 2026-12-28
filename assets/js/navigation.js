(() => {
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
  window.matchMedia('(max-width: 800px)').addEventListener('change', close);
  window.addEventListener('pageshow', close);
})();
