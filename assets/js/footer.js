(() => {
  const years = document.querySelector('.copyright-years');
  const first = Number(years.textContent);
  const wib = 7 * 60 * 60 * 1000;
  let timer;

  function update() {
    const now = Date.now() + wib;
    const year = new Date(now).getUTCFullYear();
    years.textContent = year > first ? `${first}–${year}` : String(first);
    clearTimeout(timer);
    const untilJanuary = Date.UTC(year + 1, 0, 1) - now;
    timer = setTimeout(update, Math.min(untilJanuary, 86400000));
  }

  update();
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
})();
