(() => {
  const form = document.getElementById('regression-form');
  const fileInput = document.getElementById('dataset-file');
  const status = document.getElementById('regression-status');
  const results = document.getElementById('regression-results');
  const run = form.querySelector('button[type="submit"]');
  const sample = 'x,y\n1,3\n2,5\n3,7\n4,9\n';
  const local = location.origin === 'http://127.0.0.1:8371';
  const api = local ? 'http://127.0.0.1:7860' : form.dataset.api;
  let output = '';

  function download(name, csv) {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  form.hidden = false;
  run.disabled = !api;
  fileInput.disabled = !api;
  if (!api) status.textContent = 'The demo server is not connected yet. You can download the sample CSV.';
  document.getElementById('download-sample').addEventListener('click', () => download('bromo-sample.csv', sample));
  document.getElementById('download-results').addEventListener('click', () => download('bromo-regression.csv', output));
  fileInput.addEventListener('change', () => {
    results.hidden = true;
    status.textContent = 'Ready to run.';
    output = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!api || run.disabled) return;
    const file = fileInput.files[0];
    if (!file) return;
    results.hidden = true;
    output = '';
    if (file.size > 128 * 1024) {
      status.textContent = 'The file exceeds 128 KiB.';
      return;
    }
    run.disabled = true;
    fileInput.disabled = true;
    status.textContent = 'Running regression…';
    try {
      const response = await fetch(new URL('/api/v1/regression', api), {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: file,
        signal: AbortSignal.timeout(25000)
      });
      if (!response.ok && ![413, 415, 422].includes(response.status)) {
        throw new Error('The demo server is unavailable. Please try again.');
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail);
      if (![result.rows, result.slope, result.intercept].every(Number.isFinite) ||
          typeof result.csv !== 'string') throw new Error('The demo server returned an invalid result.');
      document.getElementById('result-rows').textContent = result.rows;
      document.getElementById('result-slope').textContent = Number(result.slope.toPrecision(7));
      document.getElementById('result-intercept').textContent = Number(result.intercept.toPrecision(7));
      output = result.csv;
      results.hidden = false;
      status.textContent = 'Regression complete.';
    } catch (error) {
      status.textContent = error instanceof TypeError || error instanceof SyntaxError || error.name === 'TimeoutError'
        ? 'The demo server is unavailable. Please try again.' : error.message;
    } finally {
      run.disabled = false;
      fileInput.disabled = false;
    }
  });
})();
