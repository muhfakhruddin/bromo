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
    tools.querySelector('output').textContent = count + (count === 1 ? ' publication' : ' publications');
    empty.hidden = count > 0;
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
