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
  const sunshineHelp = $('sunshine-help').textContent;
  let uploaded, fileError = '', readingHeader = false;
  const metrics = { r2: 'R²', adjusted: 'Adjusted R²', rmse: 'RMSE', mae: 'MAE' };
  const labels = { trend: 'Weekly dengue cases', scatter: 'Climate and cases', residual: 'Weekly residuals' };
  const red = '#a61919', teal = '#116663';
  let sample, result, series = [], view = 'trend', points = [], marker;
  const selected = () => [...form.querySelectorAll('#predictors input:checked')].map(el => el.value);
  const upload = () => form.elements.source.value === 'upload';
  const number = x => x == null ? '—' : Number(x.toPrecision(4)).toString();

  const horizon = $('horizon');
  for (let i = 1; i <= 12; i++) horizon.add(new Option(i + (i === 1 ? ' week ahead' : ' weeks ahead'), i));

  const customMode = $('mode-custom');
  const overrides = new Map();
  const lagControls = new Map();
  for (const box of form.querySelectorAll('#predictors input')) {
    const select = document.createElement('select');
    select.id = 'lag-' + box.value;
    select.setAttribute('aria-label', names[box.value] + ' lag in weeks');

    const row = document.createElement('div');
    row.className = 'predictor-row';
    box.parentElement.before(row);
    const value = document.createElement('strong');
    value.className = 'lag-value';
    value.id = 'suggested-' + box.value;
    row.append(box.parentElement, select, value);
    lagControls.set(box, select);
  }

  function syncLags() {
    const custom = customMode.checked;
    $('mode-description').textContent = custom
      ? 'Choose weeks before each case week. Start with the suggestions or pick a point on the chart.'
      : 'Each variable uses the strongest eligible Spearman correlation, positive or negative.';
    $('lag-column').textContent = custom ? 'Your lag' : 'Suggested lag';
    $('reset-lags').hidden = !custom || !overrides.size;
    for (const [box, select] of lagControls) {
      const key = box.value;
      const peak = analysis?.peaks[key];
      const choice = custom && overrides.has(key) ? overrides.get(key) : peak?.lag;
      const enabled = box.checked && !box.disabled;
      const value = $('suggested-' + key);
      value.hidden = custom;
      value.textContent = enabled && peak ? duration(peak.lag) : '—';
      select.hidden = !custom;
      select.disabled = !custom || !enabled;
      select.value = choice ?? '';
      const invalid = enabled && (!select.value || select.selectedOptions[0].disabled);
      select.setAttribute('aria-invalid', String(invalid));
      if (invalid) select.value = '';
    }
  }

  const lagLabel = key => '(t − ' + result.lags[key] + ')';

  const {labels: climateNames} = climateLags;
  const cutoff = $('calibration-end'), maximum = $('max-lag');
  let dataset, analysis, activeKey, activeLag;
  const minLag = () => Math.max(1, Number(horizon.value));
  const duration = n => n + (n === 1 ? ' week' : ' weeks');
  const signed = r => r == null ? '—' : (r > 0 ? '+' : '') + r.toFixed(3).replace('-', '−');

  function setDataset(data) {
    dataset = data;
    overrides.clear();
    $('mode-auto').checked = true;
    analysis = null;
    $('lag-study').hidden = !data;
    cutoff.replaceChildren();
    horizon.value = '0';
    $('horizon-help').textContent = 'Choose a horizon before reviewing climate lags.';
    maximum.value = '16';
    for (const [box, select] of lagControls) {
      box.disabled = !data?.keys.includes(box.value);
      box.checked = !box.disabled;
      select.replaceChildren();
    }
    $('sunshine-help').textContent = sunshineHelp;
    if (!data) return;
    $('sunshine-help').textContent = data.keys.includes('sunshine') ? sunshineHelp : 'Sunshine unavailable in this CSV.';
    for (let i = 4; i <= data.rows.length; i++) cutoff.add(new Option(data.rows[i-1].week, i));
    const length = data.rows.length;
    cutoff.value = Math.min(length, Math.max(20, Math.floor(length * .7)));
    activeKey = data.keys.includes('rainfall') ? 'rainfall' : data.keys[0];
    updateAnalysis();
  }

  function updateAnalysis() {
    if (!dataset) return;
    const end = Number(cutoff.value);
    const limit = Math.min(Number(maximum.value), end - 3);
    for (const option of horizon.options) option.disabled = Number(option.value) > limit;
    if (Number(horizon.value) > limit) horizon.value = '0';
    const first = minLag();
    analysis = climateLags.analyze(dataset, limit, end, first);
    const {peaks, scores} = analysis;
    for (const [box, select] of lagControls) {
      const key = box.value;
      select.replaceChildren();
      if (!scores[key]) continue;
      const placeholder = new Option('Choose lag', '');
      placeholder.disabled = true;
      select.add(placeholder);
      for (const {lag, rho} of scores[key]) {
        const option = new Option(duration(lag), lag);
        option.disabled = lag < first || rho === null;
        select.add(option);
      }
      box.disabled = !peaks[key];
      if (!peaks[key]) box.checked = false;
    }
    syncLags();
    $('horizon-help').textContent = 'Eligible lags ' + first + '–' + limit +
      ' weeks before each case week.' + (first > 1 ? ' Shorter lags would need future climate data.' : '');
    $('pair-count').textContent = (end - limit) + ' matched weeks · ' +
      dataset.rows[limit].week + ' – ' + dataset.rows[end-1].week;
    $('lag-tabs').replaceChildren();
    $('lag-heat').replaceChildren();
    const header = $('lag-heat').createTHead().insertRow();
    for (const title of ['Weeks', ...scores[activeKey].map(d => d.lag)]) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = title;
      header.append(th);
    }
    const body = $('lag-heat').createTBody();
    for (const key of dataset.keys) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = climateNames[key];
      tab.dataset.key = key;
      tab.onclick = () => inspectLag(key, Number($('lag-' + key).value) || first);
      $('lag-tabs').append(tab);
      const row = body.insertRow();
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = climateNames[key];
      row.append(title);
      for (const {lag, rho} of scores[key]) {
        const cell = row.insertCell();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tone-' + (rho < 0 ? 'negative' : 'positive') + '-' + Math.round(Math.abs(rho) * 4);
        btn.textContent = signed(rho);
        btn.dataset.key = key;
        btn.dataset.lag = lag;
        btn.setAttribute('aria-label', climateNames[key] + ', lag ' + lag + ', rho ' + signed(rho));
        btn.onclick = () => inspectLag(key, lag);
        cell.append(btn);
      }
    }
    inspectSelection();
  }

  function inspectSelection() {
    if (!analysis) return;
    const chosen = Number($('lag-' + activeKey).value);
    inspectLag(activeKey, chosen || analysis.peaks[activeKey]?.lag || minLag());
  }

  function inspectLag(key, lag) {
    $('lag-bars').classList.toggle('redraw', activeKey !== key);
    activeKey = key;
    activeLag = lag;
    const {scores, peaks, end} = analysis;
    const peak = peaks[key], rho = scores[key][lag-1].rho;
    const label = climateNames[key];
    $('lag-title').textContent = label + ' and cases';
    $('lag-peak').textContent = peak ? 'Highest eligible |ρ| · ' + duration(peak.lag) : 'No eligible lag';
    $('lag-peak').disabled = !peak;
    $('lag-peak').onclick = () => inspectLag(key, peak.lag);
    $('lag-detail').textContent = 'Lag ' + lag + '   ·   ρ = ' + signed(rho);
    $('week-pair').textContent = label + ' ' + dataset.rows[end-1-lag].week + ' → cases ' + dataset.rows[end-1].week;
    const applied = selected().includes(key) && Number($('lag-' + key).value) === lag;
    $('lag-choice').textContent = rho === null ? 'No variation' : lag < minLag() ? 'Needs future climate' :
      applied ? (customMode.checked ? 'Custom' : 'Automatic') + ' · ' + duration(lag) :
      customMode.checked ? 'Apply ' + duration(lag) : 'Use in Custom';
    $('lag-choice').dataset.applied = String(applied);
    $('lag-choice').disabled = rho === null || lag < minLag() || applied;
    for (const b of document.querySelectorAll('#lag-tabs button, #lag-heat button')) {
      b.setAttribute('aria-pressed', b.dataset.key === key && (!b.dataset.lag || Number(b.dataset.lag) === lag));
    }
    const plot = $('lag-bars');
    const refocus = plot.contains(document.activeElement);
    plot.replaceChildren();
    for (const {lag: k, rho: r} of scores[key]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = label + ' · lag ' + k + ' · ρ ' + signed(r);
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', k === lag);
      if (k < minLag()) b.className = 'past-limit';
      const bar = svg(b, 'svg', {viewBox:'0 0 20 210', preserveAspectRatio:'none', 'aria-hidden':true});
      const color = r < 0 ? red : teal;
      if (r != null) {
        svg(bar, 'line', {x1:10, x2:10, y1:105, y2:105-r*95, stroke:color, 'stroke-width':2, 'vector-effect':'non-scaling-stroke'});
        svg(bar, 'circle', {cx:10, cy:105-r*95, r:3, fill:color});
      }
      b.append(String(k));
      b.onclick = () => inspectLag(key, k);
      b.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        inspectLag(key, Math.min(analysis.limit, Math.max(1, k + (e.key === 'ArrowRight' ? 1 : -1))));
      };
      plot.append(b);
    }
    const point = plot.children[lag-1];
    if (refocus) point.focus({preventScroll:true});
    revealPoint();
  }

  function revealPoint() {
    const plot = $('lag-bars');
    const point = plot.children[activeLag-1];
    if (!point || !plot.clientWidth) return;
    const offset = point.getBoundingClientRect().left - plot.getBoundingClientRect().left;
    if (offset < 0 || offset + point.offsetWidth > plot.clientWidth) {
      plot.scrollLeft += offset - (plot.clientWidth - point.offsetWidth) / 2;
    }
  }

  new ResizeObserver(revealPoint).observe($('lag-bars'));

  $('lag-choice').onclick = () => {
    form.querySelector('input[value="' + activeKey + '"]').checked = true;
    customMode.checked = true;
    overrides.set(activeKey, activeLag);
    reset();
    inspectSelection();
  };
  $('reset-lags').onclick = () => {
    overrides.clear();
    reset();
    inspectSelection();
    customMode.focus({preventScroll:true});
  };
  $('lag-export').onclick = () => {
    const {scores, peaks, limit, end} = analysis;
    const rows = [['variable','lag_weeks','spearman_rho','n_pairs','first_target','last_target','horizon','eligible','candidate','selected']];
    for (const key of dataset.keys) {
      for (const {lag, rho} of scores[key]) {
        rows.push([key,lag,rho,end-limit,dataset.rows[limit].week,dataset.rows[end-1].week,horizon.value,
          lag >= minLag() && rho !== null,peaks[key]?.lag === lag,selected().includes(key) && Number($('lag-' + key).value) === lag]);
      }
    }
    download('climate-lags.csv', rows.map(row => row.join(',')).join('\r\n') + '\r\n');
  };
  for (const control of [maximum, cutoff]) control.onchange = () => { updateAnalysis(); reset(); };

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
    const guide = chart.querySelector('.guide');
    guide.setAttribute('x1', points[index][0]);
    guide.setAttribute('x2', points[index][0]);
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
    svg(chart, 'line', {class:'guide', y1:16, y2:219});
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

  const projection = $('forecast-plot');
  const step = $('forecast-step');
  const blue = '#214985';
  let forecastX = [];

  function paintProjection(canvas, exporting = false) {
    const future = result?.forecast;
    if (!future?.length) return;
    const history = series.slice(-16);
    const rows = history.concat(future);
    const cut = history.length - 1;
    const w = exporting ? 1080 : canvas.clientWidth;
    if (!w) return;
    const h = exporting ? 520 : 268;
    const scale = exporting ? 2 : Math.min(3, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * scale)) canvas.width = Math.round(w * scale);
    if (canvas.height !== Math.round(h * scale)) canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    const ink = '#242126', muted = '#5a5556', band = '#c7daf6';
    const left = w < 400 ? 44 : 64, right = w - 12;
    const top = exporting ? 110 : 24, bottom = h - (exporting ? 68 : 32);
    const values = rows.flatMap(d => [d.cases, d.fitted, d.estimate, d.lower, d.upper]).filter(Number.isFinite);
    const floor = Math.min(0, ...values), peak = Math.max(0, ...values);
    const low = floor < 0 ? floor - (peak - floor) * .04 : 0;
    const high = peak + (peak - floor) * .06;
    const x = i => left + (right - left) * i / (rows.length - 1);
    const y = v => bottom - (v - low) * (bottom - top) / (high - low || 1);
    const text = (label, px, py, color = muted, align = 'left', size = exporting ? 15 : 11) => {
      ctx.fillStyle = color;
      ctx.font = size + 'px "IBM Plex Sans", sans-serif';
      ctx.textAlign = align;
      ctx.fillText(label, px, py);
    };
    function stroke(points, color, width = 1, dash = []) {
      ctx.beginPath();
      points.forEach(([a, b]) => ctx.lineTo(a, b));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    if (exporting) {
      text('BROMO   /   Weekly dengue projections', left, 36, ink, 'left', 26);
      text('Synthetic data  ·  Origin ' + history.at(-1).week + '  ·  Cases per week', left, 62);
      const keys = [['Observed', ink], ['Fitted', red], ['Projected', blue], ['95% prediction interval', band]];
      keys.forEach(([label, color], i) => {
        const start = left + i * 155;
        stroke([[start, 85], [start + 24, 85]], color, i === 3 ? 10 : 2, i === 2 ? [5, 3] : []);
        text(label, start + 32, 90);
      });
      text('Climate lags (weeks)   ' + result.predictors.map(k => k + ' ' + result.lags[k]).join('   ·   '), left, h - 12);
    }
    for (let i = 0; i <= 4; i++) {
      const v = low + (high - low) * i / 4;
      stroke([[left, y(v)], [right, y(v)]], '#e2dcd6');
      text(Math.abs(v) >= 10000 ? v.toExponential(0) : String(+v.toFixed(1)), left - 6, y(v) + 4, muted, 'right');
    }
    const ticks = Math.min(rows.length - 1, Math.max(1, Math.floor((right - left) / (exporting ? 162 : 116))));
    for (let j = 0; j <= ticks; j++) {
      const i = Math.round(j * (rows.length - 1) / ticks);
      text(rows[i].week, x(i), bottom + 21, muted, j === 0 ? 'left' : j === ticks ? 'right' : 'center');
    }
    const xy = (i, v) => [x(cut + 1 + i), y(v)];
    future.forEach((row, i) => {
      if (row.lower == null) return;
      const prev = future[i - 1];
      if (prev?.lower != null) {
        ctx.beginPath();
        for (const [px, py] of [xy(i - 1, prev.lower), xy(i, row.lower), xy(i, row.upper), xy(i - 1, prev.upper)]) {
          ctx.lineTo(px, py);
        }
        ctx.fillStyle = band;
        ctx.fill();
      }
      stroke([xy(i, row.lower), xy(i, row.upper)], '#9ebce7', 2);
    });
    if (!exporting) {
      const selectedX = x(cut + Number(step.value));
      stroke([[selectedX, top], [selectedX, bottom]], '#6687aa', 1, [2, 4]);
    }
    stroke([[x(cut), top], [x(cut), bottom]], muted, 1, [3, 3]);
    text('Origin', x(cut) - 4, top - 6, muted, 'right');
    stroke(history.map((d, i) => [x(i), y(d.cases)]), ink, 2);
    stroke(history.map((d, i) => [x(i), y(d.fitted)]), red, 2);
    stroke([[x(cut), y(history.at(-1).cases)], ...future.map((r, i) => xy(i, r.estimate))], blue, 2, [6, 4]);
    future.forEach((row, i) => {
      const active = !exporting && row.horizon === Number(step.value);
      const [cx, cy] = xy(i, row.estimate);
      ctx.beginPath();
      ctx.arc(cx, cy, active ? 5 : 3, 0, 2 * Math.PI);
      ctx.fillStyle = blue;
      ctx.fill();
    });
    if (!exporting) forecastX = future.map((_, i) => x(cut + 1 + i));
  }

  function inspectForecast(h) {
    const row = result.forecast[h - 1];
    step.value = h;
    $('step-week').textContent = row.week + ' · +' + h + (h === 1 ? ' week' : ' weeks');
    $('step-estimate').textContent = number(row.estimate);
    $('step-interval').textContent = row.lower == null ? 'Interval unavailable' :
      '95% interval  ' + number(row.lower) + ' – ' + number(row.upper);
    step.setAttribute('aria-valuetext', [$('step-week').textContent, number(row.estimate) + ' cases',
      $('step-interval').textContent].join(', '));
    const beta = row.coefficients;
    $('step-equation').textContent = 'Projected cases(t) = ' + number(beta.intercept) +
      result.predictors.map(k => (beta[k] < 0 ? ' − ' : ' + ') + number(Math.abs(beta[k])) + ' × ' + k + lagLabel(k)).join('');
    $('step-info').textContent = 't = ' + row.week + ' · ' + row.rows + ' training pairs. Climate weeks: ' +
      result.predictors.map(key => climateNames[key] + ' ' + row.source_weeks[key]).join(' · ');
    for (const tr of document.querySelectorAll('#projections tbody tr')) {
      const active = tr.rowIndex === h;
      tr.classList.toggle('is-current', active);
      tr.querySelector('button').setAttribute('aria-pressed', active);
    }
    paintProjection(projection);
  }

  step.oninput = () => inspectForecast(Number(step.value));
  function pointForecast(event) {
    if (!forecastX.length) return;
    const x = event.clientX - projection.getBoundingClientRect().left;
    if (x < forecastX[0] - 8) return;
    const index = forecastX.reduce((best, px, i) => Math.abs(px - x) < Math.abs(forecastX[best] - x) ? i : best, 0);
    if (Number(step.value) !== index + 1) inspectForecast(index + 1);
  }
  projection.onpointermove = pointForecast;
  projection.onclick = pointForecast;
  new ResizeObserver(() => paintProjection(projection)).observe(projection);

  $('download-forecast').onclick = () => {
    const keys = result.predictors;
    const rows = [['origin_week','target_week','horizon_weeks','projected_cases','lower_95','upper_95',
      'training_pairs','intercept', ...keys.flatMap(k => [k + '_lag_weeks', k + '_coefficient', k + '_source_week'])]];
    for (const f of result.forecast) {
      rows.push([series.at(-1).week, f.week, f.horizon, f.estimate, f.lower, f.upper, f.rows,
        f.coefficients.intercept, ...keys.flatMap(k => [result.lags[k], f.coefficients[k], f.source_weeks[k]])]);
    }
    download('weekly-forecast.csv', rows.map(row => row.join(',')).join('\r\n') + '\r\n');
  };
  $('download-chart').onclick = () => {
    const canvas = document.createElement('canvas');
    paintProjection(canvas, true);
    canvas.toBlob(blob => {
      if (blob) download('weekly-forecast.png', blob);
      else $('export-status').textContent = 'Could not export the chart. Please try again.';
    });
  };

  function showForecast(rows) {
    $('see-projections').hidden = $('projections').hidden = !rows.length;
    if (!rows.length) return;
    $('forecast-period').textContent = 'Last observation ' + series.at(-1).week + ' · ' +
      rows[0].week + (rows.length > 1 ? ' – ' + rows.at(-1).week : '');
    const table = document.querySelector('#projections tbody');
    table.replaceChildren();
    for (const row of rows) {
      addRow(table, [row.week, row.horizon, number(row.estimate),
        row.lower == null ? '—' : number(row.lower) + ' to ' + number(row.upper)]);
      const cell = table.rows[table.rows.length - 1].cells[0];
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = row.week;
      button.setAttribute('aria-label', 'Inspect projection for ' + row.week);
      button.onclick = () => {
        inspectForecast(row.horizon);
        $('step-week').scrollIntoView({block: 'center'});
      };
      cell.replaceChildren(button);
    }
    step.max = rows.length;
    step.disabled = rows.length === 1;
    $('forecast-guide').textContent = 'Showing the last ' + Math.min(series.length, 16) +
      ' fitted weeks. Select a week in the table or chart to inspect its equation.';
    inspectForecast(1);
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
    const destination = data.forecast?.length ? $('forecast-title') : $('chart-title');
    destination.focus({preventScroll:true});
    destination.scrollIntoView({block:'start'});
  }

  function summary() {
    return series[0].week + ' – ' + series.at(-1).week + ' · ' + series.length + ' weeks';
  }

  function reset() {
    result = null;
    $('see-projections').hidden = $('projections').hidden = true;
    $('export-status').textContent = '';
    view = 'trend';
    syncLags();
    const count = selected().length;
    const pending = !dataset;
    const invalid = selected().filter(key => !$('lag-' + key).value);
    $('lag-mode').disabled = pending;
    $('upload-area').hidden = !upload();
    $('data-type').textContent = upload() ? 'Uploaded dataset' : 'Synthetic sample';
    $('views').hidden = $('statistics').hidden = $('regression-results').hidden = true;
    series = upload() ? [] : sample?.series ?? [];
    $('summary').textContent = series.length ? summary() : upload() ? 'Run the model to view your weekly series.' : 'Loading sample…';
    $('plot-help').textContent = series.length ? 'Move across the chart or use the slider to inspect a week. Run the model to compare observed and fitted values.' : '';
    status.textContent = pending ? (upload() ? fileError || 'Choose a CSV to continue.' : '') :
      !count ? 'Select an available predictor with varying ranks.' :
      invalid.length ? 'Choose an eligible lag for ' + invalid.map(key => climateNames[key]).join(', ') +
        ' or restore the suggested lags.' : '';
    $('model-type').textContent = count ? (count === 1 ? 'Simple' : 'Multiple') + ' linear regression' : '';
    slider.value = 0;
    run.disabled = pending || !count || readingHeader || invalid.length > 0;
    horizon.disabled = pending;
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

  function download(name, content) {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], {type:'text/csv;charset=utf-8'}));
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
      ...result.terms.map(t => [t.term,t.estimate,t.se,t.p,t.lower,t.upper,result.rows,...keys.map(k => result.metrics[k]),result.lags[t.term] ?? ''])];
    download('model-summary.csv', rows.map(row => row.join(',')).join('\r\n') + '\r\n');
  };
  form.addEventListener('change', async event => {
    if (event.target.name === 'source') setDataset(upload() ? uploaded : sample?.parsed);
    if (event.target === horizon) updateAnalysis();
    if (event.target.matches('.predictor-row select')) {
      activeKey = event.target.id.slice(4);
      overrides.set(activeKey, Number(event.target.value));
    }
    if (event.target === file) {
      const current = file.files[0];
      uploaded = null;
      fileError = '';
      setDataset(null);
      readingHeader = !!current;
      reset();
      if (!current) return;
      try {
        if (!current.size || current.size > 131072) throw Error('Choose a nonempty CSV no larger than 128 KiB.');
        const text = await current.text();
        if (file.files[0] !== current) return;
        uploaded = climateLags.parse(text);
      } catch (error) {
        if (file.files[0] !== current) return;
        fileError = error.message;
      }
      readingHeader = false;
      if (upload()) setDataset(uploaded);
    }
    reset();
    if (event.target.name === 'lagMode' || event.target.closest('.predictor-row')) inspectSelection();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (run.disabled || !dataset) return;
    reset();
    if (run.disabled) return;
    const body = upload() ? file.files[0] : sample.blob;
    if (!body.size || body.size > 131072) {
      status.textContent = 'Choose a nonempty CSV no larger than 128 KiB.';
      return;
    }
    const url = new URL('/api/v2/climate', api);
    const predictors = selected();
    url.searchParams.set('predictors', predictors.join(','));
    const lags = predictors.map(key => Number($('lag-' + key).value));
    const steps = Number(horizon.value);
    if (steps) url.searchParams.set('horizon', steps);
    url.searchParams.set('lags', lags.join(','));
    const enabled = [...form.elements].filter(el => !el.disabled);
    form.setAttribute('aria-busy', 'true');
    $('lag-study').disabled = true;
    for (const el of enabled) el.disabled = true;
    status.textContent = 'Fitting the model…';
    try {
      const response = await fetch(url, {method:'POST', headers:{'Content-Type':'text/csv'}, body,
        signal:AbortSignal.timeout(45000)});
      const data = await response.json();
      if (!response.ok) {
        status.textContent = typeof data.detail === 'string' ? data.detail : 'Check the CSV and try again.';
        return;
      }
      if (data.lag_reference !== 'target_week' || data.rows !== data.series.length || !data.csv || !data.terms || !data.metrics) throw Error();
      if (predictors.some((key, i) => (data.lags?.[key] ?? 0) !== lags[i])) {
        status.textContent = 'The server did not apply these lags. Try again later.';
        return;
      }
      if ((data.forecast?.length ?? 0) !== steps || data.forecast?.some((row, i) =>
          row.horizon !== i + 1 || !Number.isFinite(row.estimate) || !row.coefficients || !row.source_weeks)) {
        status.textContent = 'The server did not return the requested forecast. Try again later.';
        return;
      }
      showResults(data);
      status.textContent = 'Regression complete.';
    } catch {
      status.textContent = 'The demo server is unavailable. Please try again.';
    } finally {
      for (const el of enabled) el.disabled = false;
      form.removeAttribute('aria-busy');
      $('lag-study').disabled = false;
      syncLags();
    }
  };
  reset();
  fetch($('download-sample').href).then(async response => {
    if (!response.ok) throw Error();
    const blob = await response.blob();
    const parsed = climateLags.parse(await blob.text());
    sample = {blob, parsed, series:parsed.rows};
    if (!upload()) {
      setDataset(parsed);
      reset();
    }
  }).catch(() => {
    if (!upload()) $('summary').textContent = 'Sample unavailable. Upload a synthetic CSV instead.';
  }).finally(() => document.querySelector('.sample-pending')?.remove());
})();
