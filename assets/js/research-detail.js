(() => {
  const controls = document.querySelector('.figure-options');
  const buttons = controls.querySelectorAll('button');
  const caption = document.querySelector('.research-figure figcaption');
  function select(button) {
    for (const item of buttons) {
      item.setAttribute('aria-pressed', String(item === button));
      document.getElementById(item.getAttribute('aria-controls')).hidden = item !== button;
    }
    const label = caption.querySelector('a, strong');
    if (button.dataset.href) label.href = button.dataset.href;
    label.textContent = button.dataset.label;
  }
  for (const button of buttons) button.addEventListener('click', () => select(button));
  select(buttons[0]);
  controls.hidden = false;
})();
