import {nationalExample} from './demo.js';

export function dashboard(api, refresh, areas) {
  const badge = document.querySelector('.vector-prototype-badge');
  const note = document.querySelector('#period-note');
  const period = document.querySelector('#periodFilter');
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
  const explanation = document.querySelector('#vector-dashboard p.vector-demo-note:not(#map-unavailable)');
  const neutralNote = explanation.textContent;
  let seenRelease = false;
  badge.textContent = 'Checking reports…';
  document.querySelector('.period-preview').hidden = true;
  document.querySelector('.period-track').hidden = true;
  document.querySelector('.atlas-key span:last-child').textContent = 'No data';
  document.querySelector('#vectorMap').setAttribute('aria-label','Regional observation reports');
  document.querySelector('.report-table caption').textContent = 'Reports for the selected area';
  document.querySelector('#map-unavailable').textContent = 'Map unavailable. Use the reports table below.';
  let serial = 0, last, controller, painted = '';
  function paint(rows) {
    const signature = JSON.stringify(rows);
    if (painted === signature) return;
    painted = signature;
    document.dispatchEvent(new CustomEvent('bromo:atlas', {detail: rows}));
  }
  async function load() {
    const id = ++serial, selected = period.value;
    controller?.abort();
    controller = new AbortController();
    if (last?.period !== selected) {
      last = null;
      badge.textContent = 'Checking reports…';
      document.querySelector('.rank-heading .section-label').textContent = 'Selected area';
      document.querySelector('.report-table caption').textContent = 'Reports for the selected area';
      explanation.textContent = neutralNote;
      badge.removeAttribute('data-vector-demo');
      paint([]);
      note.textContent = 'Loading reports…';
    }
    retry.disabled = true;
    try {
      const result = await api.get('/atlas?period=' + selected, controller.signal);
      if (id !== serial) return;
      if (result.period !== selected || result.source !== (sandbox ? 'sandbox' : 'published')) throw Error();
      if (!Array.isArray(result.rows)) throw Error();
      if (result.hasReleases || result.rows.length) seenRelease = true;
      const demo = result.hasReleases === false && !seenRelease;
      const label = demo ? 'National demo · Synthetic data' : source;
      badge.toggleAttribute('data-vector-demo',demo);
      badge.textContent = label;
      document.querySelector('.rank-heading .section-label').textContent =
        demo ? 'National demo · Synthetic data' : sandbox ? 'Local preview' : 'Selected area';
      document.querySelector('.report-table caption').textContent = label + ' · Selected area';
      explanation.textContent = demo
        ? 'Simulated counts for all 38 provinces and 514 cities and regencies. These are examples only.'
        : neutralNote;
      paint(demo ? nationalExample(areas, selected) : result.rows);
      last = {period:selected};
      note.textContent = demo ? label : (result.rows.length ? 'Updated ' : 'No reports available · Checked ') +
        new Date().toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'}) + ' · ' + source;
    } catch {
      if (id !== serial) return;
      if (!last) badge.textContent = 'Reports unavailable';
      note.textContent = last ? badge.textContent + ' · Last successful update. Refresh failed.' : 'Reports unavailable. Retry when connected.';
    } finally {
      if (id === serial) retry.disabled = false;
    }
  }
  retry.onclick = load;
  period.addEventListener('change', load);
  document.querySelector('.reset-view').addEventListener('click', load);
  refresh(load);
  return load();
}
