(() => {
  const $ = id => document.getElementById(id);
  const form = $('regression-form');
  const api = location.origin === 'http://127.0.0.1:8371' ? 'http://127.0.0.1:7860' : form.dataset.api;
  const run = form.querySelector('[type=submit]');
  const status = $('regression-status');
  const file = $('dataset-file');
  const chart = $('chart');
  const slider = $('week');
  const variable = $('scatter-variable');
  const names = { temperature: 'Temperature (°C)', rainfall: 'Rainfall (mm)', humidity: 'Humidity (%)',
    sunshine: 'Sunshine (h/day)', intercept: 'Intercept' };
  const sunshine = form.querySelector('input[value="sunshine"]');
  const sunshineHelp = $('sunshine-help').textContent;
  let legacyFile = false, includeSunshine = sunshine.checked, readingHeader = false;
  const metrics = { r2: 'R²', adjusted: 'Adjusted R²', rmse: 'RMSE', mae: 'MAE' };
  const labels = { trend: 'Weekly dengue cases', scatter: 'Climate and cases', residual: 'Weekly residuals' };
  const red = '#a61919', teal = '#116663';
  let sample, result, series = [], view = 'trend', points = [], marker;
  const selected = () => [...form.querySelectorAll('#predictors input:checked')].map(el => el.value);
  const upload = () => form.elements.source.value === 'upload';
  const number = x => x == null ? '—' : Number(x.toPrecision(4)).toString();

  const horizon = $('horizon');
  for (let i = 1; i <= 12; i++) horizon.add(new Option(i + (i === 1 ? ' week ahead' : ' weeks ahead'), i));

  const lagControls = new Map();
  for (const box of form.querySelectorAll('#predictors input')) {
    const select = document.createElement('select');
    select.id = 'lag-' + box.value;
    select.setAttribute('aria-label', names[box.value] + ' lag in weeks');
    for (let i = 0; i <= 12; i++) select.add(new Option(i + (i === 1 ? ' week' : ' weeks'), i));
    const row = document.createElement('div');
    row.className = 'predictor-row';
    box.parentElement.before(row);
    row.append(box.parentElement, select);
    lagControls.set(box, select);
  }

  function syncLags() {
    for (const [box, select] of lagControls) select.disabled = !box.checked || box.disabled;
  }

  const lagLabel = key => result?.lags?.[key] ? '(t − ' + result.lags[key] + ')' : '(t)';

  function svg(parent, tag, attrs, text) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }

  for (let i = 0; i < 23; i++) {
    const y = 181 + i * 1.6;
    svg($('contours'), 'path', {
      d: 'M5 ' + y + ' Q72 ' + (y - 20) + ' 130 ' + (y - 56 + i) +
         ' T210 ' + (y - 57 + i * 2) + ' Q240 ' + (y - 30) + ' 311 ' +
         (y - 91 + i * 2.8) + ' T471 ' + (y - 41 + i * 1.5),
      stroke: '#497675', 'stroke-width': .8, opacity: .78
    });
  }

  function inspect(index) {
    const row = series[index];
    if (!row) return;
    slider.value = index;
    marker.setAttribute('cx', points[index][0]);
    marker.setAttribute('cy', points[index][1]);
    const detail = [row.week, row.cases + ' cases'];
    if (view === 'scatter') detail.push(names[variable.value] + ' ' + lagLabel(variable.value) + ' · ' + row[variable.value]);
    if (result) detail.push('Fitted ' + number(row.fitted), 'Residual ' + number(row.residual));
    $('point-info').textContent = detail.join('  ·  ');
    slider.setAttribute('aria-valuetext', detail.join(', '));
  }

  function draw() {
    const scatter = view === 'scatter', residual = view === 'residual';
    $('chart-title').textContent = labels[view];
    $('scatter-label').hidden = !scatter;
    for (const button of $('views').children) button.setAttribute('aria-pressed', button.dataset.view === view);
    chart.replaceChildren();
    $('plot').hidden = !series.length;
    $('upload-guide').hidden = !upload() || !!result;
    if (!series.length) return;
    const w = Math.max(190, chart.clientWidth), h = 254, l = w < 400 ? 40 : 54, right = w - 25;
    chart.setAttribute('viewBox', [0, 0, w, h].join(' '));
    const xs = series.map((d, i) => scatter ? d[variable.value] : i);
    const ys = series.map(d => residual ? d.residual : d.cases);
    const fit = result && view === 'trend' ? series.map(d => d.fitted) : [];
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(0, ...ys, ...fit), maxY = Math.max(0, ...ys, ...fit);
    const x = n => l + (n - minX) / (maxX - minX || 1) * (right - l);
    const y = n => 219 - (n - minY) / (maxY - minY || 1) * 203;
    const tick = n => Math.abs(n) >= 10000 ? n.toExponential(0) : number(n);
    for (let i = 0; i <= 4; i++) {
      const value = minY + (maxY - minY) * i / 4;
      svg(chart, 'line', {x1: l, x2: right, y1: y(value), y2: y(value), stroke: '#e2dcd6'});
      svg(chart, 'text', {x: l - 8, y: y(value) + 4, 'text-anchor':'end'}, tick(value));
    }
    const count = Math.min(series.length - 1, w < 440 ? 2 : 4);
    for (let i = 0; i <= count; i++) {
      const value = minX + (maxX - minX) * i / count;
      const index = Math.round(value);
      svg(chart, 'text', {x:x(scatter ? value : index), y:244, 'text-anchor':i === 0 ? 'start' : i === count ? 'end' : 'middle'},
        scatter ? tick(value) : series[index].week);
    }
    points = xs.map((n, i) => [x(n), y(ys[i])]);
    const line = (points, stroke, dash = '') => svg(chart, 'polyline', {
      points: points.map(p => p.join(',')).join(' '), fill:'none', stroke, 'stroke-width':2,
      'stroke-linejoin':'round', 'stroke-dasharray':dash || 'none'
    });
    if (scatter) {
      for (const [cx,cy] of points) svg(chart,'circle',{cx,cy,r:3.6,fill:teal,opacity:.74});
    } else if (residual) {
      for (const [cx,cy] of points) svg(chart,'line',{x1:cx,x2:cx,y1:y(0),y2:cy,stroke:cy > y(0) ? red : teal,
        'stroke-width':Math.min(6, .72 * (right - l) / points.length)});
      line([[l,y(0)],[right,y(0)]], '#625855');
    } else {
      line(points, teal);
      if (fit.length) line(fit.map((n, i) => [x(i), y(n)]), red, '6 3');
    }
    marker = svg(chart, 'circle', {r:5, fill:red,stroke:'white','stroke-width':2});
    $('legend').textContent = residual ? 'Observed minus fitted · cases' :
      scatter ? 'Observed cases by ' + names[variable.value].toLowerCase() : 'Observed cases';
    if (fit.length) {
      const key = document.createElement('span');
      key.textContent = 'Fitted cases';
      $('legend').append(key);
    }
    slider.max = series.length - 1;
    inspect(Number(slider.value));
  }

  function addRow(table, values) {
    const tr = table.insertRow();
    values.forEach((value, i) => {
      const cell = tr.insertCell();
      cell.dataset.heading = table.closest('table').tHead.rows[0].cells[i].textContent;
      cell.textContent = value;
    });
  }

  function showForecast(rows) {
    $('projections').hidden = !rows.length;
    if (!rows.length) return;
    $('forecast-period').textContent = 'Last observation ' + series.at(-1).week + ' · ' +
      rows[0].week + (rows.length > 1 ? ' – ' + rows.at(-1).week : '');
    const table = document.querySelector('#projections tbody');
    table.replaceChildren();
    for (const row of rows) {
      addRow(table, [row.week, row.horizon, number(row.estimate),
        row.lower == null ? '—' : number(row.lower) + ' to ' + number(row.upper)]);
    }
  }

  function showResults(data) {
    result = data;
    series = data.series;
    showForecast(data.forecast ?? []);
    variable.replaceChildren(...data.predictors.map(key => new Option(names[key] + ' ' + lagLabel(key), key)));
    $('summary').textContent = summary() + ' · ' + data.missing + ' missing values';
    $('views').hidden = $('statistics').hidden = $('regression-results').hidden = false;
    $('plot-help').textContent = 'Move across the chart or use the slider to inspect each week.';
    const dl = document.querySelector('.demo-metrics');
    dl.replaceChildren();
    for (const [key, title] of Object.entries(metrics)) {
      const pair = document.createElement('div');
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = title;
      dd.textContent = data.metrics[key].toFixed(key === 'rmse' || key === 'mae' ? 2 : 3);
      pair.append(dt, dd);
      dl.append(pair);
    }
    const table = document.querySelector('#statistics tbody');
    table.replaceChildren();
    let equation = 'Fitted cases(t) = ';
    for (const {term, estimate, se, p, lower, upper} of data.terms) {
      equation += term === 'intercept' ? number(estimate) :
        (estimate < 0 ? ' − ' : ' + ') + number(Math.abs(estimate)) + ' × ' + term + lagLabel(term);
      const label = term === 'intercept' ? names[term] : names[term] + ' ' + lagLabel(term);
      addRow(table, [label, number(estimate), number(se), p != null && p < .001 ? '< 0.001' : number(p),
        lower == null ? '—' : number(lower) + ' to ' + number(upper)]);
    }
    $('equation').textContent = equation;
    draw();
    $('chart-title').focus({preventScroll:true});
    $('chart-title').scrollIntoView({block:'start'});
  }

  function summary() {
    return series[0].week + ' – ' + series.at(-1).week + ' · ' + series.length + ' weeks';
  }

  function reset() {
    result = null;
    $('projections').hidden = true;
    view = 'trend';
    const legacy = upload() && legacyFile;
    sunshine.disabled = legacy;
    sunshine.checked = !legacy && includeSunshine;
    syncLags();
    $('sunshine-help').textContent = legacy ? 'Unavailable in this five-column CSV.' : sunshineHelp;
    const count = selected().length;
    const pending = upload() ? !file.files.length : !sample;
    $('upload-area').hidden = !upload();
    $('data-type').textContent = upload() ? 'Uploaded dataset' : 'Synthetic sample';
    $('views').hidden = $('statistics').hidden = $('regression-results').hidden = true;
    series = upload() ? [] : sample?.series ?? [];
    $('summary').textContent = series.length ? summary() : upload() ? 'Run the model to view your weekly series.' : 'Loading sample…';
    $('plot-help').textContent = series.length ? 'Move across the chart or use the slider to inspect a week. Run the model to compare observed and fitted values.' : '';
    status.textContent = !count ? 'Select a climate predictor.' : pending && upload() ? 'Choose a CSV to continue.' : '';
    $('model-type').textContent = count ? (count === 1 ? 'Simple' : 'Multiple') + ' linear regression' : '';
    slider.value = 0;
    run.disabled = pending || !count || readingHeader;
    draw();
  }

  chart.addEventListener('pointermove', event => {
    const rect = chart.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    let best = Infinity, index = 0;
    points.forEach(([px,py], i) => {
      const distance = (px - x) ** 2 + (view === 'scatter' ? (py - y) ** 2 : 0);
      if (distance < best) { best = distance; index = i; }
    });
    inspect(index);
  });
  slider.addEventListener('input', () => inspect(Number(slider.value)));
  variable.addEventListener('change', draw);
  for (const button of $('views').children) button.onclick = () => { view = button.dataset.view; draw(); };
  new ResizeObserver(draw).observe(chart);

  function download(name, csv) {
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('download-sample').onclick = event => {
    if (!sample) return;
    event.preventDefault();
    download('climate-sample.csv', sample.blob);
  };
  $('download-results').onclick = () => download('weekly-results.csv', result.csv);
  $('download-model').onclick = () => {
    const keys = Object.keys(metrics);
    const rows = [['term','estimate','standard_error','p_value','lower_95','upper_95','weeks',...keys,'lag_weeks'],
      ...result.terms.map(t => [t.term,t.estimate,t.se,t.p,t.lower,t.upper,result.rows,...keys.map(k => result.metrics[k]),result.lags?.[t.term] ?? (t.term === 'intercept' ? '' : 0)])];
    download('model-summary.csv', rows.map(row => row.join(',')).join('\r\n') + '\r\n');
  };
  form.addEventListener('change', async event => {
    if (event.target === sunshine) includeSunshine = sunshine.checked;
    if (event.target === file) {
      const current = file.files[0];
      legacyFile = false;
      readingHeader = !!current;
      reset();
      if (!current) return;
      const text = await current.slice(0, 512).text().catch(() => '');
      if (file.files[0] !== current) return;
      const header = text.split(/\r?\n/, 1)[0].split(',').map(column => column.trim().toLowerCase());
      legacyFile = header.join(',') === 'week,temperature,rainfall,humidity,cases';
      readingHeader = false;
    }
    reset();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (run.disabled) return;
    reset();
    const body = upload() ? file.files[0] : sample.blob;
    if (!body.size || body.size > 131072) {
      status.textContent = 'Choose a nonempty CSV no larger than 128 KiB.';
      return;
    }
    const url = new URL('/api/v1/climate', api);
    url.searchParams.set('predictors', selected().join(','));
    const predictors = selected();
    const lags = predictors.map(key => Number($('lag-' + key).value));
    const steps = Number(horizon.value);
    if (steps) url.searchParams.set('horizon', steps);
    if (lags.some(Boolean)) url.searchParams.set('lags', lags.join(','));
    for (const el of form.elements) el.disabled = true;
    status.textContent = 'Fitting the model…';
    try {
      const response = await fetch(url, {method:'POST', headers:{'Content-Type':'text/csv'}, body,
        signal:AbortSignal.timeout(45000)});
      const data = await response.json();
      if (!response.ok) {
        status.textContent = typeof data.detail === 'string' ? data.detail : 'Check the CSV and try again.';
        return;
      }
      if (data.rows !== data.series.length || !data.csv || !data.terms || !data.metrics) throw Error();
      if (predictors.some((key, i) => (data.lags?.[key] ?? 0) !== lags[i])) {
        status.textContent = 'The server did not apply these lags. Try again later.';
        return;
      }
      if ((data.forecast?.length ?? 0) !== steps || data.forecast?.some((row, i) =>
          row.horizon !== i + 1 || !Number.isFinite(row.estimate) || !row.coefficients)) {
        status.textContent = 'The server did not return the requested forecast. Try again later.';
        return;
      }
      showResults(data);
      status.textContent = 'Regression complete.';
    } catch {
      status.textContent = 'The demo server is unavailable. Please try again.';
    } finally {
      for (const el of form.elements) el.disabled = false;
      sunshine.disabled = upload() && legacyFile;
      syncLags();
    }
  };
  reset();
  fetch($('download-sample').href).then(async response => {
    if (!response.ok) throw Error();
    const blob = await response.blob();
    const rows = (await blob.text()).trim().split(/\r?\n/).slice(1);
    sample = {blob, series:rows.map(row => {
      const cells = row.split(',');
      return {week:cells[0], cases:Number(cells.at(-1))};
    })};
    if (!upload()) reset();
  }).catch(() => {
    if (!upload()) $('summary').textContent = 'Sample unavailable. Upload a synthetic CSV instead.';
  });
})();
