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

(() => {
  const drawings = [
    ['M3 48C27 48 29 9 57 15S82 66 115 46S145 4 161 20S181 48 198 27',
      '<path d="M3 48C27 48 29 9 57 15S82 66 115 46S145 4 161 20S181 48 198 27" transform="translate(0 7)"/>'],
    ['M8 49L58 21 95 42 137 14 190 33',
      '<path d="M8 49L27 13 58 21 71 60 95 42 115 58 137 14 172 54 190 33M27 13L95 42 172 54 115 58M58 21L137 14"/>' +
      [8,58,95,137,190].map((x,i)=>'<circle cx="'+x+'" cy="'+[49,21,42,14,33][i]+'" r="4"/>').join('')],
    ['M3 55H23V39H30V55H51V12H58V55H107V33H114V55H128V19H135V55H175V43H182V55H198',
      '<path d="M4 58H198M4 35H198M4 12H198" stroke-dasharray="1 4"/>'],
    ['M39 34C51 0 147 0 161 34C148 69 54 69 39 34Z',
      '<circle cx="39" cy="34" r="19"/><circle cx="161" cy="34" r="19"/><path d="M72 3L83 9 76 18M128 49L118 59 131 64"/>'],
    ['M3 38H42L49 29 57 41 66 10 75 56 84 25 96 38H133L142 32 150 41 157 15 165 52 174 38H198',
      '<path d="M3 31Q32 4 61 31T119 31T197 31M3 43Q32 16 61 43T119 43T197 43"/>']
  ];
  document.querySelectorAll('.model-index a').forEach((link, i) => {
    if (!drawings[i]) return;
    const [line, backdrop] = drawings[i];
    link.insertAdjacentHTML('beforeend',
      '<svg class="model-sketch" aria-hidden="true" viewBox="0 0 200 68" fill="none" stroke="currentColor">' +
      '<g opacity=".38">' + backdrop + '</g><path stroke-width="2" d="' + line + '"/>' +
      '<circle r="9" fill="currentColor" opacity=".16"/><circle r="4" fill="currentColor" stroke="white"/></svg>');
    const sketch = link.querySelector('.model-sketch');
    const trace = sketch.querySelector(':scope > path');
    const dots = sketch.querySelectorAll(':scope > circle');
    let frame, length;
    function mark(fraction) {
      length ??= trace.getTotalLength();
      const {x, y} = trace.getPointAtLength(fraction * length);
      for (const node of dots) node.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
    }
    function rest() {
      cancelAnimationFrame(frame);
      mark(.63);
    }
    link.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = link.getBoundingClientRect();
        if (rect.width) mark(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
      });
    }, {passive:true});
    link.addEventListener('pointerleave', rest);
    rest();
  });
})();
