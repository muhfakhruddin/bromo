(() => {
  const browse = document.querySelector('.browse');
  const controls = browse.querySelectorAll('button');
  for (const button of controls) {
    button.addEventListener('click', () => {
      for (const item of controls) {
        const active = item === button;
        item.setAttribute('aria-pressed', String(active));
        document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
      }
    });
  }
  browse.hidden = false;
})();
