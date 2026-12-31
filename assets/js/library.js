(() => {
  const library = document.querySelector('.library');
  const tools = library.querySelector('.library-tools');
  const input = tools.querySelector('input');
  const buttons = tools.querySelectorAll('[data-filter]');
  const empty = library.querySelector('.empty-library');
  const groups = library.querySelectorAll('.paper-group');
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const index = [...library.querySelectorAll('.paper')].map(paper => ({
    paper,
    topic: paper.closest('.paper-group').dataset.topic,
    text: normalize([paper.id, ...Array.from(paper.querySelectorAll('h3, .citation, .product-tag'),
      item => item.textContent)].join(' '))
  }));

  const route = document.createElement('div');
  route.className = 'paper-route';
  route.innerHTML = '<div class="paper-stops" role="group" aria-label="Preview a paper"></div><div aria-live="polite"></div>';
  tools.after(route);
  const stops = route.firstElementChild, summary = route.lastElementChild;
  const ordered = [...index].sort((a,b) =>
    (a.paper.querySelector('time')?.textContent || '9999').localeCompare(b.paper.querySelector('time')?.textContent || '9999'));
  function preview(item) {
    for (const entry of ordered) entry.stop.setAttribute('aria-pressed', entry === item);
    const paper = item.paper;
    const heading = document.createElement('h3');
    heading.textContent = paper.querySelector('h3').textContent;
    const jump = document.createElement('a');
    jump.href = '#' + paper.id;
    jump.textContent = 'View record ↓';
    const product = paper.querySelector('.paper-actions a[href^="products/"]');
    summary.replaceChildren(heading, jump);
    if (product) {
      const link = document.createElement('a');
      link.href = product.getAttribute('href');
      link.textContent = product.textContent.trim();
      summary.append(link);
    }
    if (summary.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      summary.getAnimations().forEach(animation => animation.cancel());
      summary.animate([{opacity:.5,translate:'0 7px'}, {opacity:1,translate:'0 0'}],
        {duration:320, easing:'ease-out'});
    }
  }
  for (const item of ordered) {
    const stop = document.createElement('button');
    const label = item.paper.querySelector('.model-placeholder-label');
    const date = document.createElement('strong');
    date.textContent = label.querySelector('time')?.textContent || 'Working paper';
    stop.append(date, label.lastChild.textContent.trim());
    stop.type = 'button';
    stop.onclick = () => preview(item);
    stops.append(stop);
    item.stop = stop;
  }
  function filter(topic) {
    const terms = normalize(input.value).trim().split(/\s+/);
    let count = 0;
    for (const item of index) {
      item.paper.hidden = (topic !== 'all' && topic !== item.topic)
        || !terms.every(term => item.text.includes(term));
      if (!item.paper.hidden) count++;
    }
    groups.forEach(group => {
      group.hidden = !group.querySelector('.paper:not([hidden])');
    });
    buttons.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.filter === topic));
    tools.querySelector('output').textContent = count + (count === 1 ? ' record' : ' records');
    empty.hidden = count > 0;
    route.hidden = !count;
    for (const item of ordered) item.stop.hidden = item.paper.hidden;
    if (count) preview(ordered.find(item => !item.paper.hidden));
  }

  function reset() {
    input.value = '';
    filter('all');
  }

  input.addEventListener('input', () => filter(tools.querySelector('[aria-pressed="true"]').dataset.filter));
  buttons.forEach(btn => btn.addEventListener('click', () => filter(btn.dataset.filter)));
  empty.querySelector('button').addEventListener('click', () => {
    reset();
    input.focus();
  });

  document.querySelector('.reference-index').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && document.getElementById(link.hash.slice(1))?.hidden) reset();
  });
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('.paper[hidden]')) {
      reset();
      target.focus();
    }
  });

  for (const button of library.querySelectorAll('.copy-citation')) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const status = button.nextElementSibling;
      const citation = button.previousElementSibling;
      try {
        await navigator.clipboard.writeText(citation.textContent);
        status.textContent = 'Copied';
      } catch {
        window.getSelection().selectAllChildren(citation);
        status.textContent = 'Text selected. Use your device’s Copy command.';
      }
    });
  }

  tools.hidden = false;
  filter('all');
})();
