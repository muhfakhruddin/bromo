export function dashboard(api, refresh) {
  const badge = document.querySelector('.vector-prototype-badge');
  const note = document.querySelector('#period-note');
  const period = document.querySelector('#periodFilter');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'atlas-refresh';
  retry.textContent = 'Refresh';
  const update = document.createElement('div');
  update.className = 'atlas-update';
  note.before(update);
  update.append(note,retry);
  const sandbox = api.preview;
  const source = sandbox ? 'Local preview · Synthetic reports' : 'Published reports';
  badge.textContent = source;
  document.querySelector('.period-preview').hidden = true;
  document.querySelector('.period-track').hidden = true;
  document.querySelector('.atlas-key span:last-child').textContent = 'No data';
  document.querySelector('#vectorMap').setAttribute('aria-label','Regional observation reports');
  document.querySelector('.report-table caption').textContent = 'Reports for the selected area';
  document.querySelector('#map-unavailable').textContent = 'Map unavailable. Use the reports table below.';
  document.querySelector('#vector-dashboard p.vector-demo-note:not(#map-unavailable)').textContent =
    'Colors show report counts, not disease risk. Gray indicates no available data.';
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
      paint([]);
      note.textContent = 'Loading reports…';
    }
    retry.disabled = true;
    try {
      const result = await api.get('/atlas?period=' + selected, controller.signal);
      if (id !== serial) return;
      if (result.period !== selected || result.source !== (sandbox ? 'sandbox' : 'published')) throw Error();
      paint(result.rows);
      last = {period:selected};
      note.textContent = (result.rows.length ? 'Updated ' : 'No reports available · Checked ') +
        new Date().toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'}) + ' · ' + source;
    } catch {
      if (id === serial) note.textContent = last ? 'Offline or unavailable. Showing the last successful update.' : 'Reports unavailable. Retry when connected.';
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
