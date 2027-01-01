(() => {
  const get = id => document.getElementById('study-' + id);
  const upload = get('file');
  const cursor = get('cursor');
  const status = get('status');
  const buttons = document.querySelectorAll('#workspace [data-method]');
  const levels = ['province', 'city', 'district', 'village'].map(get);
  const lag = get('lag');
  const api = location.origin === 'http://127.0.0.1:18371' ? 'http://127.0.0.1:17865'
    : 'https://azharhf-bromo-models.hf.space';
  const message = 'Run either model, or run both to compare the same week.';
  const results = new Map();
  let revision = 0;
  let csv = '';
  let sample = '';
  let series = [];
  let directory = {};
  let requestId = 0;
  let place;

  function fill(i, entries, selected) {
    const opts = entries.sort((a, b) => a[1].localeCompare(b[1], 'id')).map(
      ([code, name]) => new Option(name.trim(), code));
    if (i > 0) opts.unshift(new Option(['', 'Province total', 'Regency or city total', 'District total'][i], ''));
    levels[i].replaceChildren(...opts);
    levels[i].disabled = !entries.length;
    if (selected) levels[i].value = selected;
  }

  async function fetchNames(id) {
    const response = await fetch('../../assets/regions/' + id + '.json');
    if (!response.ok) throw Error();
    return response.json();
  }

  async function locate(index = -1) {
    const id = ++requestId;
    clear();
    place = null;
    upload.value = '';
    upload.disabled = true;
    get('reset').disabled = true;
    get('retry').hidden = true;
    get('place').textContent = 'Loading areas…';
    for (let i = Math.max(0, index + 1); i < levels.length; i++) fill(i, []);
    try {
      if (index < 0) {
        const names = await fetchNames('index');
        if (requestId !== id) return;
        fill(0, Object.entries(names), '31');
      }
      if (index <= 0) {
        const data = await fetchNames(levels[0].value);
        if (requestId !== id) return;
        directory = data;
      }
      const defaults = ['', '31.75', '31.75.01', '31.75.01.1003'];
      for (let i = Math.max(1, index + 1); i < levels.length; i++) {
        const parent = levels[i - 1].value;
        if (!parent) break;
        fill(i, Object.entries(directory).filter(([k]) => k.slice(0, k.lastIndexOf('.')) === parent),
          index < 0 ? defaults[i] : '');
      }
      const selected = levels.filter(s => s.value);
      place = {code: selected.at(-1).value, name: selected.map(s => s.selectedOptions[0].text).join(' / ')};
      get('place').textContent = place.name + ' · ' + place.code;
      upload.disabled = false;
      get('reset').disabled = false;
      reset();
    } catch {
      get('place').textContent = 'Area directory unavailable. Check your connection and retry.';
      get('retry').hidden = false;
    }
  }

  levels.forEach((select, i) => select.addEventListener('change', () => locate(i)));
  get('retry').addEventListener('click', () => locate(levels[0].value ? 0 : -1));


  function save(name, text) {
    const link = document.createElement('a');
    link.download = 'bromo-' + (place?.code || 'study') + '-' + name + '.csv';
    link.href = URL.createObjectURL(new Blob([text], {type: 'text/csv'}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function inspect() {
    const index = Number(cursor.value);
    const [week, count] = series[index];
    get('value').textContent = 'Study week ' + week + ' · ' + count + (count === 1 ? ' case' : ' cases');
    cursor.setAttribute('aria-valuetext', get('value').textContent);
    get('plot').querySelector('.current')?.classList.remove('current');
    get('plot').children[index].classList.add('current');
  }

  function plot() {
    const max = Math.max(1, ...series.map(row => row[1]));
    const width = 640 / series.length;
    get('plot').replaceChildren(...series.map(([, count], i) => {
      const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      const h = count ? Math.max(6, count / max * 126) : 3;
      for (const [key, value] of Object.entries({x: width * (i + .1), y: 129 - h, width: width * .8, height: h})) {
        bar.setAttribute(key, value);
      }
      if (!count) bar.classList.add('zero');
      return bar;
    }));
    cursor.max = series.length - 1;
    cursor.value = cursor.max;
    cursor.disabled = false;
    inspect();
  }

  function compare() {
    const panel = get('compare');
    panel.replaceChildren();
    panel.hidden = results.size !== 2;
    if (panel.hidden) return;
    const models = ['BIIM','RLSIM'].map(key => results.get(key));
    const max = Math.max(1, ...models.map(model => model.predicted));
    const heading = document.createElement('h3');
    heading.textContent = 'Projected cases · Study week ' + models[0].target;
    panel.append(heading);
    for (const model of models) {
      const label = document.createElement('label');
      const meter = document.createElement('meter');
      meter.max = max;
      meter.value = model.predicted;
      label.append(model.method, meter, String(model.predicted));
      panel.append(label);
    }
  }

  function pickWeek(event) {
    if (cursor.disabled || event.type === 'pointermove' && event.pointerType === 'touch') return;
    const box = get('plot').getBoundingClientRect();
    const i = Math.floor(series.length * (event.clientX - box.left) / box.width);
    if (i < 0 || i >= series.length || Number(cursor.value) === i) return;
    cursor.value = i;
    inspect();
  }
  get('plot').addEventListener('pointermove', pickWeek);
  get('plot').addEventListener('click', pickWeek);

  function clear() {
    revision++;
    results.clear();
    compare();
    for (const button of buttons) get(button.dataset.method).removeAttribute('aria-busy');
    csv = '';
    get('save').hidden = true;
    status.textContent = '';
    for (const button of buttons) {
      button.disabled = true;
      get(button.dataset.method).replaceChildren();
    }
    get('plot').replaceChildren();
    cursor.disabled = true;
    get('value').textContent = '';
    get('summary').textContent = '';
    get('title').textContent = 'Weekly cases';
  }

  function load(text, source) {
    const [header, ...lines] = text.trim().split(/\r?\n/);
    if (header !== sample.split('\n')[0] || lines.length < 24 || lines.length > 256) {
      throw Error('Match the sample headers and include 24–256 rows.');
    }
    const fields = header.split(',');
    let last;
    series = lines.map((line, i) => {
      const cells = line.split(',');
      const row = cells.map(Number);
      if (cells.length !== fields.length || cells.some(v => !/^\d+(\.\d+)?$/.test(v)) ||
          !/^[1-9]\d{0,5}$/.test(cells[0]) || (i && row[0] !== last + 1) ||
          !Number.isInteger(row[1]) || row.some(n => n > 1e7) ||
          row.some((n, j) => j > 1 && (n === 8888 || n === 9999 || (fields[j] === 'humidity_pct' && n > 100)))) {
        throw Error('Check row ' + (i + 1) + ' for missing values, units or week order.');
      }
      last = row[0];
      return row;
    });
    if (last >= 999999) throw Error('Use a final study week below 999999.');
    csv = text;
    get('title').textContent = levels.find(s => s.value === place.code).selectedOptions[0].text + ' · ' + source;
    get('summary').textContent = series.length + ' weeks · ' + series.filter(r => !r[1]).length +
      ' zero weeks · Target week ' + (last + 1);
    plot();
    status.textContent = message;
    buttons.forEach(b => b.disabled = !place);
  }

  function reset() {
    clear();
    upload.value = '';
    const rows = [['study_week', 'cases', 'humidity_pct', 'rainfall_mm']];
    const counts = [0,0,1,2,0,0,0,3,0,2,1,0,0,0,0,1,0,2,4,0,0,0,1,0,2,0,0,3,2,0,1,0];
    counts.forEach((n, i) => rows.push([i + 1, n, 72 + i * 7 % 19, i * 29 % 122]));
    sample = rows.map(row => row.join(',')).join('\n');
    load(sample, 'Synthetic sample');
  }

  async function run(button) {
    const version = revision;
    const method = button.dataset.method;
    const output = get(method);
    button.disabled = true;
    output.textContent = 'Running…';
    results.delete(method);
    compare();
    output.setAttribute('aria-busy', 'true');
    get('save').hidden = !results.size;
    try {
      const response = await fetch(api + '/api/v1/intermittent?lag=' + lag.value + '&method=' + method, {
        method: 'POST', headers: {'Content-Type': 'text/csv'}, body: csv, signal: AbortSignal.timeout(60000)
      });
      if (version !== revision) return;
      if (!response.headers.get('content-type')?.includes('application/json')) throw Error('Model service unavailable. Please try again shortly.');
      const r = await response.json();
      if (version !== revision) return;
      if (!response.ok) throw Error(r.detail || 'Check the model service.');
      if (r.lag !== Number(lag.value) || r.method !== method || r.target !== series.at(-1)[0] + 1) throw Error('Result mismatch.');
      const value = document.createElement('strong');
      value.textContent = r.predicted + (r.predicted === 1 ? ' case' : ' cases');
      const note = document.createElement('p');
      note.textContent = method === 'BIIM'
        ? 'Score ' + r.score.toFixed(4) + ' · Threshold ' + r.threshold.toFixed(3)
        : 'Current run ' + r.age + ' · Estimated length ' + r.duration +
          (r.fallback ? ' · Median used for limited run history.' : '');
      output.replaceChildren(value, note);
      results.set(method, {...r, region_code: place.code, region: '"' + place.name.replaceAll('"', '""') + '"'});
      compare();
      get('save').hidden = false;
      status.textContent = 'Study week ' + r.target + ' · Based on the supplied history only.';
    } catch (error) {
      if (version === revision) output.textContent = error.message;
    } finally {
      if (version === revision) {
        output.removeAttribute('aria-busy');
        button.disabled = !place;
      }
    }
  }

  cursor.addEventListener('input', inspect);
  lag.addEventListener('change', () => {
    if (!csv) return;
    const current = csv;
    clear();
    load(current, upload.files.length ? 'Uploaded series' : 'Synthetic sample');
  });
  get('reset').addEventListener('click', reset);
  get('template').addEventListener('click', () => save('sample', sample));
  upload.addEventListener('change', async () => {
    const file = upload.files[0];
    if (!file) return reset();
    clear();
    const version = revision;
    try {
      if (file.size > 12000 || !/\.csv$/i.test(file.name)) throw Error('Choose a CSV up to 12 KB.');
      const text = await file.text();
      if (version === revision) load(text, 'Uploaded series');
    } catch (error) {
      if (version === revision) status.textContent = error.message;
    }
  });
  buttons.forEach(b => b.addEventListener('click', () => run(b)));
  get('save').addEventListener('click', () => {
    const fields = ['region_code','region','lag','method','target','predicted','gate','magnitude','steps','score','threshold','age','duration','fallback'];
    save('results', [fields.join(','), ...Array.from(results.values(), r => fields.map(k => r[k] ?? '').join(','))].join('\n'));
  });
  locate();
})();
