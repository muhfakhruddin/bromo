import {nationalExample} from './demo.js';

function coverage(areas) {
  const group = document.querySelector('.coverage-terrain g');
  for (let i = -12; i <= 12; i++) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    line.setAttribute('href', '#ridge');
    line.setAttribute('x', i * 9);
    line.setAttribute('y', i * 3);
    group.append(line);
  }
  const totals = Object.values(areas);
  function measure(id, max) {
    const display = document.getElementById(id);
    const value = document.createElement('b');
    display.replaceChildren(value, ' / ' + max);
    return n => {
      value.textContent = n ?? '—';
      display.nextElementSibling.style.setProperty('--share', n ? n / max : 0);
    };
  }
  const provinces = measure('coverage-provinces', totals.length);
  const cities = measure('coverage-cities', totals.reduce((n,p) => n + Object.keys(p.cities).length, 0));
  return (rows, period) => {
    document.getElementById('coverage-scope').textContent = 'Indonesia · ' + period;
    provinces(rows && new Set(rows.map(r => r.province)).size);
    cities(rows?.length);
  };
}

export function dashboard(api, refresh, areas) {
  const badge = document.querySelector('.vector-prototype-badge');
  const note = document.querySelector('#period-note');
  const period = document.querySelector('#periodFilter');
  const detail = document.querySelector('#source-detail');
  const controls = document.querySelectorAll('.source-switch button');
  const updateCoverage = coverage(areas);
  const dashboard = document.getElementById('vector-dashboard');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'atlas-refresh';
  retry.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 4v6h-6M3 20v-6h6M3.6 9a9 9 0 0 1 15-3.2L21 10M3 14l2.4 4.2A9 9 0 0 0 20.4 15"/>
  </svg>Refresh`;
  const update = document.createElement('div');
  update.className = 'atlas-update';
  note.before(update);
  update.append(note,retry);
  const sandbox = api.preview;
  const source = sandbox ? 'Local preview · Synthetic reports' : 'Published reports';
  const explanation = dashboard.querySelector('p.vector-demo-note:not(#map-unavailable)');
  const neutralNote = explanation.textContent;
  document.querySelector('.period-preview').hidden = true;
  document.querySelector('.period-track').hidden = true;
  document.querySelector('.atlas-key span:last-child').textContent = 'No data';
  document.querySelector('#vectorMap').setAttribute('aria-label','Regional observation reports');
  document.querySelector('#map-unavailable').textContent = 'Map unavailable. Use the reports table below.';

  // Auto-select only until the visitor explicitly chooses a source.
  let choice, seenRelease = false, serial = 0, last, controller, painted;
  function render(mode, rows, label, description) {
    const demo = mode === 'demo';
    const state = rows ? mode : 'unavailable';
    dashboard.dataset.atlas = state;
    dashboard.toggleAttribute('data-verified-only', !sandbox && state === 'published');
    controls.forEach(b => b.setAttribute('aria-pressed', b.dataset.source === mode));
    badge.toggleAttribute('data-vector-demo',demo);
    badge.textContent = label;
    detail.textContent = description;
    document.querySelector('.rank-heading .section-label').textContent =
      demo ? 'National demo · Synthetic data' : sandbox ? 'Local preview' : 'Selected area';
    document.querySelector('.report-table caption').textContent = label + ' · Selected area';
    explanation.textContent = demo ? 'Simulated counts for all 38 provinces and 514 cities and regencies. These are examples only.' : neutralNote;
    dashboard.querySelector('.vector-stat-note').textContent = demo ? 'Synthetic observations' :
      state === 'published' && !sandbox ? 'Published observations' : 'Community observations';
    updateCoverage(rows, period.selectedOptions[0].text);
    const signature = state + JSON.stringify(rows);
    if (signature === painted) return;
    painted = signature;
    document.dispatchEvent(new CustomEvent('bromo:atlas', {detail:rows || []}));
  }
  function showDemo() {
    render('demo', nationalExample(areas, period.value), 'National demo · Synthetic data',
      'Explore simulated observations across Indonesia.');
    note.textContent = 'National demo · Synthetic data · ' + period.selectedOptions[0].text;
    last = {period:period.value, mode:'demo'};
  }
  async function load() {
    const id = ++serial, selected = period.value;
    controller?.abort();
    retry.hidden = choice === 'demo';
    if (choice === 'demo') {
      retry.disabled = false;
      if (last?.mode !== 'demo' || last.period !== selected) showDemo();
      return;
    }
    controller = new AbortController();
    if (last?.period !== selected || (choice && choice !== last?.mode)) {
      last = null;
      render(choice, null, 'Checking reports…', 'Checking for published reports…');
      note.textContent = 'Loading reports…';
    }
    retry.disabled = true;
    try {
      const result = await api.get('/atlas?period=' + selected, controller.signal);
      if (id !== serial) return;
      const rows = result.rows;
      if (result.period !== selected || result.source !== (sandbox ? 'sandbox' : 'published') ||
          typeof result.hasReleases !== 'boolean' || !Array.isArray(rows) ||
          new Set(rows.map(r => r.city)).size !== rows.length ||
          !rows.every(r => areas[r.province]?.cities[r.city] && Number.isSafeInteger(r.total) && r.total > 0 &&
            [r.verified,r.pending,r.reported].every(n => Number.isSafeInteger(n) && n >= 0) &&
            r.total === r.verified + r.pending + r.reported)) throw Error('Invalid atlas');
      if (result.withdrawn === true) {
        seenRelease = true;
        render('published', [], 'Publication on hold', 'The BROMO team is reviewing the published totals.');
        note.textContent = 'Publication on hold · Regional totals are temporarily unavailable.';
        last = {period:selected, mode:'published', withdrawn:true};
        return;
      }
      if (result.hasReleases || rows.length) seenRelease = true;
      if (!choice && !seenRelease) return showDemo();
      render('published', rows, source, sandbox ? 'Local test data only. Nothing is published to the live map.' :
        'Only verified observations released by the team are shown.');
      last = {period:selected, mode:'published'};
      const stamp = result.publishedAt && new Date(result.publishedAt);
      const published = stamp && Number.isFinite(stamp.getTime()) ?
        'Published ' + stamp.toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}) + ' · ' : '';
      const checked = new Date().toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
      note.textContent = (rows.length ? '' : 'No reports available · ') + published +
        (sandbox ? 'Updated ' : 'Checked ') + checked + (sandbox ? ' · ' + source : '');
    } catch {
      if (id !== serial) return;
      if (!sandbox && last?.mode === 'published' && !last.withdrawn) last = null;
      if (!last) render(choice, null, 'Reports unavailable', 'Retry the connection or explore the demo independently.');
      note.textContent = last ? badge.textContent + ' · Last successful update. Refresh failed.' : 'Reports unavailable. Retry when connected.';
    } finally {
      if (id === serial) retry.disabled = false;
    }
  }
  for (const button of controls) {
    button.disabled = false;
    button.onclick = () => {
      choice = button.dataset.source;
      load();
    };
  }
  document.querySelector('.atlas-empty button').onclick = () => {
    const demo = document.querySelector('[data-source="demo"]');
    demo.click();
    demo.focus({preventScroll:true});
    dashboard.scrollIntoView({block:'start'});
  };
  retry.onclick = load;
  period.addEventListener('change', load);
  document.querySelector('.reset-view').addEventListener('click', load);
  refresh(load);
  return load();
}
