function hasMapStyles() {
  // Failed requests can still leave an empty or inaccessible stylesheet.
  try {
    return document.getElementById("leaflet-css").sheet?.cssRules.length > 0;
  } catch {
    return false;
  }
}

function initializeMap() {
  if (!window.L || !hasMapStyles()) {
    document.querySelector(".vector-map-container").hidden = true;
    document.getElementById("map-unavailable").hidden = false;
    document.querySelector(".report-details").open = true;
    return null;
  }

  const map = L.map("vectorMap", {
    zoomControl: true,
    scrollWheelZoom: false,
    minZoom: 1,
    zoomSnap: 0.25,
    zoomAnimation: false,
    maxZoom: 18
  });

  map.setView([-2.5, 118], 5);
  L.control.scale({ imperial: false }).addTo(map);
  map.attributionControl.addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
  return map;
}

let map, boundaries, tiles;

// Demo reports do not represent surveillance findings.
const connected = !document.documentElement.hasAttribute('data-vector-example');
function reportSuffix() {
  return connected && !document.querySelector('[data-vector-demo]') ? ' reports' : ' demo reports';
}
function withheld(key) {
  return (key === 'pending' || key === 'reported') &&
    document.getElementById('vector-dashboard').hasAttribute('data-verified-only');
}
let reports = connected ? [] : [
  {
    province: "31",
    city: "31.75",
    lat: -6.225,
    lng: 106.900,
    total: 100,
    verified: 62,
    pending: 25,
    reported: 13
  },
  {
    province: "31",
    city: "31.74",
    lat: -6.261,
    lng: 106.811,
    total: 72,
    verified: 39,
    pending: 21,
    reported: 12
  },
  {
    province: "32",
    city: "32.73",
    lat: -6.917,
    lng: 107.619,
    total: 88,
    verified: 48,
    pending: 24,
    reported: 16
  },
  {
    province: "32",
    city: "32.71",
    lat: -6.595,
    lng: 106.817,
    total: 46,
    verified: 21,
    pending: 15,
    reported: 10
  },
  {
    province: "32",
    city: "32.76",
    lat: -6.403,
    lng: 106.794,
    total: 61,
    verified: 31,
    pending: 18,
    reported: 12
  },
  {
    province: "36",
    city: "36.71",
    lat: -6.178,
    lng: 106.632,
    total: 53,
    verified: 26,
    pending: 17,
    reported: 10
  },
  {
    province: "33",
    city: "33.74",
    lat: -6.967,
    lng: 110.417,
    total: 34,
    verified: 15,
    pending: 12,
    reported: 7
  },
  {
    province: "35",
    city: "35.78",
    lat: -7.258,
    lng: 112.752,
    total: 67,
    verified: 35,
    pending: 19,
    reported: 13
  },
  {
    province: "51",
    city: "51.71",
    lat: -8.671,
    lng: 115.213,
    total: 28,
    verified: 14,
    pending: 8,
    reported: 6
  }
];
function getDensityColor(total) {
  if (total >= 80) {
    return "#a61919";
  }
  if (total >= 50) {
    return "#ef6c35";
  }
  return "#f0c84b";
}

const { provinces: areas, national, districts } = typeof indonesia === 'undefined'
  ? { provinces: {}, national: {}, districts: {} } : indonesia;
const provinceFilter = document.getElementById('provinceFilter');
const cityFilter = document.getElementById('cityFilter');
const getCityName = (province, city) => areas[province].cities[city].replace(' Administrasi', '');
const getProvinceName = province => province === '31' ? 'DKI Jakarta' : areas[province].name;

function getFilteredReports() {
  return reports.filter(r => (provinceFilter.value === 'all' || r.province === provinceFilter.value)
    && (cityFilter.value === 'all' || r.city === cityFilter.value));
}

function updateSummary(filtered) {
  for (const [key, amount, share] of [
    ['total', 'totalReports'],
    ['verified', 'verifiedReports', 'verifiedPercent'],
    ['pending', 'pendingReports', 'pendingPercent'],
    ['reported', 'reportedOnly', 'reportedPercent']
  ]) {
    if (withheld(key)) {
      document.getElementById(amount).textContent = '—';
      document.getElementById(share).textContent = 'Not published';
      continue;
    }
    const sum = filtered.reduce((acc, r) => acc + r[key], 0);
    document.getElementById(amount).textContent = filtered.length ? sum : '—';
    if (share) {
      const total = filtered.reduce((acc, r) => acc + r.total, 0);
      document.getElementById(share).textContent = total
        ? Math.round(sum / total * 100) + '% of reports' : connected ? 'No data' : 'No demo data';
    }
  }
}

function updateCityOptions() {
  const province = provinceFilter.value;
  if (cityFilter.dataset.province === province) return;
  const options = document.createDocumentFragment();
  options.append(new Option('All Cities / Regencies', 'all'));
  const regions = province === 'all' ? Object.keys(areas) : [province];
  for (const code of regions) {
    const group = document.createElement('optgroup');
    group.label = getProvinceName(code);
    for (const [id, name] of Object.entries(areas[code].cities)) {
      group.append(new Option(name, id));
    }
    options.append(group);
  }
  cityFilter.replaceChildren(options);
  cityFilter.dataset.province = province;
}

function updateReportTable(filteredReports) {
  const rows = document.getElementById("report-rows");
  rows.replaceChildren();
  rows.closest("details").hidden = false;

  if (!filteredReports.length) {
    const cell = rows.insertRow().insertCell();
    cell.colSpan = 5;
    cell.textContent = connected ? "No reports available for this area." : "No demonstration reports for this area.";
    return;
  }

  for (const report of filteredReports) {
    const row = rows.insertRow();
    const city = document.createElement("th");
    city.scope = "row";
    city.textContent = getCityName(report.province, report.city);
    row.append(city);
    for (const key of ["total", "verified", "pending", "reported"]) {
      row.insertCell().textContent = withheld(key) ? '—' : report[key];
    }
  }
}

function createPopup(report) {

  const verifiedPercentage =
    report.total > 0
      ? Math.round(
          (report.verified / report.total) * 100
        )
      : 0;

  return `

    <div class="report-popup">

      <div class="report-popup-label">
        ${connected && document.querySelector('[data-vector-demo]') ? 'SYNTHETIC DATA' : 'SUSPECTED VECTOR REPORTS'}
      </div>

      <div class="report-popup-city">
        ${getCityName(report.province, report.city)}
      </div>

      <div class="report-popup-province">
        ${getProvinceName(report.province)}
      </div>

      <div class="report-popup-total">
        ${report.total} Reports
      </div>

      <div>
        Verified:
        <strong>${report.verified}</strong>
      </div>

      <div>
        Pending Verification:
        <strong>${withheld('pending') ? 'Not published' : report.pending}</strong>
      </div>

      <div>
        Reported Only:
        <strong>${withheld('reported') ? 'Not published' : report.reported}</strong>
      </div>

      <div class="report-popup-share">
        Verified proportion:
        <strong>${verifiedPercentage}%</strong>
      </div>

    </div>

  `;

}

let provinces = [...new Set(reports.map(report => report.province))];
const atlasLink = document.getElementById('province-link');
let currentProvince = 0;
let metric = 'total';

function showProvince(index) {
  if (!provinces.length) return;
  currentProvince = (index + provinces.length) % provinces.length;
  const province = provinces[currentProvince];
  const total = reports.filter(r => r.province === province).reduce((sum, r) => sum + r.total, 0);
  atlasLink.querySelector('span').textContent = getProvinceName(province);
  atlasLink.querySelector('strong').textContent = total + reportSuffix() + ' →';
  for (const item of document.querySelectorAll('.atlas-chart [data-area]')) {
    item.classList.toggle('active', item.dataset.area === province);
  }
}

function setupAtlas(first = true) {
  const pins = document.querySelector('.atlas-pins');
  function svg(parent, tag, attrs) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent.append(element);
    return element;
  }
  const land = document.querySelector('.atlas-land');
  if (first) land.replaceChildren();
  pins.replaceChildren();
  for (const [code, { geometry, center }] of Object.entries(national)) {
    const project = ([lng, lat]) => [(18 + (lng - 95) * 13.4).toFixed(1), (142 - lat * 13.4).toFixed(1)];
    if (first) {
      const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      const d = parts.map(([ring]) => 'M' + ring.map(project).join('L') + 'Z').join('');
      svg(land, 'path', { d, 'data-area': code });
    }
    if (!provinces.includes(code)) continue;
    const pin = svg(pins, 'g', { 'data-area': code, transform: 'translate(' + project([...center].reverse()) + ')' });
    svg(pin, 'circle', { r: 15, class: 'outer-ring' });
    svg(pin, 'circle', { r: 4.5 });
  }
  if (first) {
  document.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => showProvince(currentProvince + Number(button.dataset.step)));
  });
  atlasLink.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    selectArea(provinces[currentProvince]);
  });
  }
  atlasLink.closest('figcaption').hidden = !provinces.length;
  if (provinces.length) showProvince(0);
}

function renderVerification(filtered) {
  const profile = document.querySelector('.status-profile');
  const strip = profile.querySelector('.status-strip');
  const cards = document.querySelectorAll('.vector-workflow-card');
  const total = filtered.reduce((sum, item) => sum + item.total, 0);
  const area = document.getElementById('selectedArea').textContent;
  profile.hidden = false;
  profile.querySelector('strong').textContent = area + (total ? ' · ' + total + reportSuffix() : connected ? ' · No data' : ' · No demo data');
  strip.replaceChildren();
  strip.hidden = !total;
  ['reported', 'pending', 'verified'].forEach((key, index) => {
    const count = filtered.reduce((sum, item) => sum + item[key], 0);
    const segment = document.createElement('span');
    segment.style.flexGrow = count;
    strip.append(segment);
    let value = cards[index].querySelector('.status-count');
    if (!value) {
      value = document.createElement('strong');
      value.className = 'status-count';
      cards[index].querySelector('h3').after(value);
    }
    value.textContent = withheld(key) ? 'Not published' : total ? count + (connected ? reportSuffix() : ' reports') : '—';
  });
}

function setupExamples() {
  for (const link of document.querySelectorAll('.sample-link')) {
    const sample = reports.find(report => report.city === link.dataset.example);
    if (!sample) continue;
    const name = getCityName(sample.province, sample.city);
    link.textContent = name + ' · ' + sample.total + ' reports';
    link.setAttribute('aria-label', link.textContent + ', view on map');
    link.hidden = false;
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      selectArea(sample.province, sample.city);
    });
  }
}

function renderRanking(filtered) {
  const list = document.getElementById('ranking-list');
  const byShare = metric === 'verified';
  const value = r => byShare ? 100 * r.verified / r.total : r.total;
  const sorted = [...filtered].sort((a, b) => value(b) - value(a));
  list.replaceChildren();
  if (!sorted.length) {
    list.textContent = 'Choose another area or reset the filters.';
    return;
  }
  const max = byShare ? 100 : Math.max(...reports.map(r => r.total));
  if (sorted.length > 10) document.querySelector('.rank-heading p').textContent =
    'Top 10 of ' + sorted.length + ' areas. See the full table below.';
  for (const report of sorted.slice(0, 10)) {
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('span');
    name.textContent = getCityName(report.province, report.city);
    const bar = document.createElement('meter');
    bar.max = max;
    bar.value = value(report);
    bar.setAttribute('aria-hidden', 'true');
    const amount = document.createElement('strong');
    amount.textContent = byShare ? value(report).toFixed(1) + '%' : report.total;
    button.append(name, bar, amount);
    const code = provinceFilter.value === 'all' ? report.province : report.city;
    button.dataset.region = code;
    linkRegion(button, code);
    button.addEventListener('click', () => {
      selectArea(report.province, report.city);
      cityFilter.focus();
    });
    list.append(button);
  }
}

const statusBox = document.getElementById('boundary-status');
const loading = new Map();

function loadDistricts(code) {
  if (!loading.has(code)) {
    const request = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/maps/' + code + '.js';
      script.onload = () => districts[code] ? resolve() : reject();
      script.onerror = reject;
      document.head.append(script);
    });
    loading.set(code, request.finally(() => loading.delete(code)));
  }
  return loading.get(code);
}

const extent = document.querySelector('.extent-controls');
const [mainland, provinceWide] = extent.querySelectorAll('button');
let revision = 0;

function changeExtent(full) {
  mainland.setAttribute('aria-pressed', !full);
  provinceWide.setAttribute('aria-pressed', full);
  fitSelection();
}

mainland.addEventListener('click', () => changeExtent(false));
provinceWide.addEventListener('click', () => changeExtent(true));

function placeLabels() {
  const occupied = [];
  const labels = boundaries.getLayers().filter(layer => layer instanceof L.Tooltip);
  const nodes = labels.map(label => label.getElement());
  const boxes = nodes.map(node => node.getBoundingClientRect());
  for (const [i, node] of nodes.entries()) {
    const box = boxes[i];
    const overlap = occupied.some(other => box.left < other.right + 4 && box.right + 4 > other.left &&
      box.top < other.bottom + 4 && box.bottom + 4 > other.top);
    node.style.visibility = overlap ? 'hidden' : '';
    if (!overlap) occupied.push(box);
  }
}

function fitSelection() {
  if (!map || !boundaries.getLayers().length) return;
  map.invalidateSize({ pan: false });
  let bounds = boundaries.getBounds();
  if (!extent.hidden && mainland.getAttribute('aria-pressed') === 'true') {
    bounds = L.latLngBounds([]);
    boundaries.eachLayer(layer => {
      if (layer instanceof L.Polygon && layer.options.code !== '31.01') bounds.extend(layer.getBounds());
    });
  }
  map.fitBounds(bounds, { padding: [18, 18], animate: false, maxZoom: 14 });
  placeLabels();
}

function linkRegion(node, code) {
  const workspace = document.querySelector('.atlas-workspace');
  function clear() {
    workspace.querySelectorAll('.emphasis').forEach(el => el.classList.remove('emphasis'));
  }
  function highlight() {
    clear();
    const matches = workspace.querySelectorAll('[data-region="' + code + '"]');
    for (const el of matches) {
      el.classList.add('emphasis');
      if (el.dataset.band) document.querySelectorAll('.atlas-key span')[el.dataset.band]?.classList.add('emphasis');
    }
  }
  node.addEventListener('pointerenter', highlight);
  node.addEventListener('focus', highlight);
  node.addEventListener('pointerleave', clear);
  node.addEventListener('blur', clear);
}

function addArea(code, { center, geometry }, province) {
  const overview = province === 'all';
  const name = overview ? getProvinceName(code) : getCityName(province, code);
  const matches = reports.filter(r => (overview ? r.province : r.city) === code);
  const total = matches.reduce((sum, r) => sum + r.total, 0);
  const label = name + (matches.length ? ', ' + total + (connected ? reportSuffix() : ' reports') : connected ? ', no data' : ', no demo data');
  const layer = L.GeoJSON.geometryToLayer(geometry, {
    code, smoothFactor: 0.25, color: '#516673', weight: 1,
    fillColor: matches.length ? getDensityColor(total) : '#c7cfd4',
    fillOpacity: matches.length ? .86 : .74
  }).addTo(boundaries);
  const path = layer.getElement();
  path.dataset.region = code;
  path.dataset.band = !matches.length ? 3 : total >= 80 ? 2 : total >= 50 ? 1 : 0;
  linkRegion(path, code);
  path.setAttribute('role', 'button');
  path.setAttribute('tabindex', '0');
  path.setAttribute('aria-label', label);
  layer.bindTooltip(label, { sticky: true, offset: [8, -12] });
  layer.on('mouseover', () => layer.setStyle({ weight: 2, color: '#541124' }));
  layer.on('mouseout', () => layer.setStyle({ weight: 1, color: '#516673' }));

  // Small provinces can be only a pixel wide at the national zoom level.
  // Use the administrative centre, never a contributor's coordinates.
  if (overview && matches.length && provinces.length <= 5 && withheld('pending')) {
    const caption = document.createElement('span');
    caption.textContent = name + ' · ' + total + ' reports';
    L.tooltip({ permanent:true, className:'province-count', direction:'top', offset:[0,-6], opacity:1 })
      .setContent(caption).setLatLng(center).addTo(boundaries);
  }
  if (!overview) {
    path.setAttribute('aria-expanded', 'false');
    layer.bindPopup(matches.length ? createPopup(matches[0]) : label, { maxWidth: 230 });
    layer.on('popupopen', () => path.setAttribute('aria-expanded', 'true'));
    layer.on('popupclose', () => path.setAttribute('aria-expanded', 'false'));
    if (matches.length || (province === '31' && code !== '31.01')) {
      const text = document.createElement('span');
      text.textContent = name.replace(/^Kota Jakarta /, 'Jakarta ');
      if (matches.length) {
        const amount = document.createElement('strong');
        amount.textContent = total + ' reports';
        text.append(amount);
      }
      L.tooltip({ permanent: true, className: 'area-count', direction: 'center', opacity: 1 })
        .setContent(text).setLatLng(center).addTo(boundaries);
    }
  }

  function activate() {
    if (overview) {
      selectArea(code);
      cityFilter.focus({ preventScroll: true });
    } else if (cityFilter.value !== code) {
      selectArea(province, code);
      const selected = boundaries.getLayers()[0];
      selected.getElement().focus({ preventScroll: true });
      selected.openPopup(center);
    } else {
      if (layer.isPopupOpen()) layer.closePopup();
      else layer.openPopup(center);
    }
  }

  if (overview) layer.on('click', activate);
  else layer.on('click', () => {
    if (cityFilter.value !== code) activate();
  });
  path.addEventListener('focus', () => {
    map.panInside(center, { padding: [25, 25], animate: false });
    layer.openTooltip(center);
  });
  path.addEventListener('blur', () => layer.closeTooltip());
  path.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      L.DomEvent.stop(event);
      activate();
    } else if (event.key === 'Escape') {
      L.DomEvent.stop(event);
      layer.closePopup();
      layer.closeTooltip();
    }
  });
}

let focusAnimation;
async function renderBoundaries(province, city, refresh = false) {
  if (!map) return;
  const requestId = ++revision;
  extent.hidden = true;
  map.stop();
  map.closePopup();
  document.querySelectorAll('.atlas-workspace .emphasis').forEach(el => el.classList.remove('emphasis'));
  boundaries.clearLayers();
  if (!refresh && tiles) tiles.remove();
  statusBox.hidden = true;
  if (province !== 'all' && !districts[province]) {
    statusBox.hidden = false;
    statusBox.textContent = 'Loading boundaries…';
    try {
      await loadDistricts(province);
    } catch {
      if (revision === requestId) {
        statusBox.textContent = 'Boundaries unavailable. Select the province again to retry.';
      }
      return;
    }
    if (revision !== requestId) return;
    statusBox.hidden = true;
  }
  const group = province === 'all' ? national : districts[province];
  const codes = city === 'all' ? Object.keys(group) : [city];
  extent.hidden = province !== '31' || city !== 'all';
  const hasReports = code => reports.some(r => r.city === code);
  codes.sort((a,b) => Number(hasReports(b)) - Number(hasReports(a)));
  for (const code of codes) addArea(code, group[code], province);
  if (refresh && map.getZoom() !== undefined) {
    placeLabels();
    return;
  }
  changeExtent(false);
  const pane = map.getPane('mapPane');
  focusAnimation?.cancel();
  if (pane.animate && !document.hidden && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    focusAnimation = pane.animate([{ scale: '.93', opacity: .48 }, { scale: '1', opacity: 1 }],
      {duration: 370, easing:'cubic-bezier(.2,.7,.22,1)'});
  }
  if (tiles && province !== 'all') tiles.addTo(map);
}

function selectArea(province, city = 'all', refresh = false) {
  provinceFilter.value = province;
  updateCityOptions();
  cityFilter.value = city;
  document.getElementById('selectedArea').textContent =
    city !== 'all' ? getCityName(province, city) + ', ' + getProvinceName(province)
    : province !== 'all' ? getProvinceName(province) : 'Indonesia';
  const filtered = getFilteredReports();
  const empty = !filtered.length && document.getElementById('vector-dashboard').dataset.atlas === 'published';
  document.querySelector('.atlas-empty').hidden = !empty;
  document.querySelector('.rank-heading p').hidden = empty;
  document.querySelector('.rank-controls').hidden = !filtered.length;
  document.getElementById('ranking-list').hidden = !filtered.length;
  document.querySelector('.rank-heading p').textContent = !filtered.length ? connected ? 'No reports available.' : 'No sample cities in this selection.'
    : city === 'all' ? 'Select a city to focus the map.' : connected ? 'Selected area' : 'Demonstration reports';
  updateSummary(filtered);
  updateReportTable(filtered);
  renderRanking(filtered);
  renderVerification(filtered);
  renderBoundaries(province, city, refresh);
}

for (const code of Object.keys(areas).sort((a,b) => getProvinceName(a).localeCompare(getProvinceName(b)))) {
  provinceFilter.append(new Option(getProvinceName(code), code));
}
function scheduleMap() {
  const container = document.getElementById('vectorMap');
  const dashboard = document.getElementById('vector-dashboard');
  let observer, started = false, finish;
  const ready = new Promise(resolve => { finish = resolve; });
  window.vectorMapReady = () => { load(); return ready; };
  function load() {
    if (started) return;
    started = true;
    observer?.disconnect();
    dashboard.removeEventListener('focusin', load);
    window.removeEventListener('beforeprint', load);
    const script = document.createElement('script');
    script.src = 'assets/vendor/leaflet/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = 'anonymous';
    container.setAttribute('aria-busy', 'true');
    script.onload = script.onerror = () => {
      container.removeAttribute('aria-busy');
      finish();
      map = initializeMap();
      if (!map) return;
      boundaries = L.featureGroup().addTo(map);
      if (location.protocol !== 'file:' && !document.querySelector('meta[name="vector-api"][data-mode="preview"]')) {
        tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          { maxZoom: 19, noWrap: true, updateWhenIdle: true });
      }
      map.on('zoomend', placeLabels);
      map.on('dragstart zoomstart', () => focusAnimation?.cancel());
      let width = container.clientWidth;
      new ResizeObserver(() => {
        if (connected && width === container.clientWidth) {
          map.invalidateSize({ animate: false });
          placeLabels();
          return;
        }
        width = container.clientWidth;
        fitSelection();
      }).observe(container);
      renderBoundaries(provinceFilter.value, cityFilter.value);
    };
    document.head.append(script);
  }
  if (!('IntersectionObserver' in window)) return load();
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) load();
  }, { rootMargin: '260px 0px' });
  observer.observe(container);
  dashboard.addEventListener('focusin', load);
  window.addEventListener('beforeprint', load);
}
provinceFilter.addEventListener('change', () => selectArea(provinceFilter.value));
cityFilter.addEventListener('change', () => {
  const city = cityFilter.value;
  selectArea(city === 'all' ? provinceFilter.value : city.slice(0, 2), city);
});
const periodFilter = document.getElementById('periodFilter');
const periodNote = document.getElementById('period-note');
const defaultNote = periodNote.textContent;
const track = document.querySelector('.period-track');
const playback = track.querySelector('button');
const scrub = track.querySelector('input');
const periods = ['30', '90', '365', 'all'];
let timer;
function stopPreview() {
  clearInterval(timer);
  timer = null;
  playback.setAttribute('aria-pressed', 'false');
  playback.querySelector('span').textContent = 'Play period preview';
}
function syncPeriod() {
  scrub.value = periods.indexOf(periodFilter.value);
  track.querySelector('output').textContent = periodFilter.selectedOptions[0].text;
  scrub.setAttribute('aria-valuetext', periodFilter.selectedOptions[0].text);
  if (connected) return;
  periodNote.textContent = periodFilter.value === 'all' ? defaultNote
    : periodFilter.selectedOptions[0].text + ' · Preview only. Undated sample reports are still shown for all periods.';
}
function previewPeriod(i) {
  periodFilter.value = periods[i];
  syncPeriod();
  if (i === periods.length - 1) stopPreview();
}
periodFilter.addEventListener('change', () => { stopPreview(); syncPeriod(); });
scrub.addEventListener('input', () => { stopPreview(); previewPeriod(Number(scrub.value)); });
playback.addEventListener('click', () => {
  if (timer) return stopPreview();
  if (periodFilter.value === 'all') previewPeriod(0);
  playback.setAttribute('aria-pressed', 'true');
  playback.querySelector('span').textContent = 'Pause period preview';
  timer = setInterval(() => previewPeriod(Number(scrub.value) + 1), 1750);
});
document.addEventListener('visibilitychange', stopPreview);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) stopPreview(); }).observe(track);
}
track.hidden = connected;
syncPeriod();
document.querySelector('.reset-view').addEventListener('click', () => {
  stopPreview();
  previewPeriod(3);
  selectArea('all');
});
const metrics = document.querySelectorAll('[data-metric]');
metrics.forEach(button => button.addEventListener('click', () => {
  metric = button.dataset.metric;
  metrics.forEach(item => item.setAttribute('aria-pressed', item === button));
  renderRanking(getFilteredReports());
}));

if (Object.keys(areas).length) {
  setupAtlas();
  if (!connected) setupExamples();
  else document.addEventListener('bromo:atlas', ({detail}) => {
    const counts = ['verified', 'pending', 'reported'];
    reports = detail.filter(row => areas[row.province]?.cities[row.city] &&
      Number.isSafeInteger(row.total) && row.total > 0 &&
      counts.every(key => Number.isSafeInteger(row[key]) && row[key] >= 0) &&
      row.total === row.verified + row.pending + row.reported);
    provinces = [...new Set(reports.map(row => row.province))];
    setupAtlas(false);
    selectArea(provinceFilter.value, cityFilter.value, true);
  });
  selectArea('all');
  scheduleMap();
} else {
  document.getElementById('vector-dashboard').querySelectorAll('button,select').forEach(el => el.disabled = true);
  document.querySelector('.vector-map-container').hidden = true;
  document.querySelector('.atlas-figure').hidden = true;
  const message = document.getElementById('map-unavailable');
  message.textContent = 'Location data unavailable. Reload to try again.';
  message.hidden = false;
  updateSummary(reports);
}
