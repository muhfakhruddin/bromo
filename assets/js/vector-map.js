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
    minZoom: 4,
    maxZoom: 18
  });

  map.setView([-2.5, 118], 5);
  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }
  ).addTo(map);
  return map;
}

const map = initializeMap();

// The prototype covers a subset of administrative areas.
const areas = {

  indonesia: {
    name: "Indonesia",
    center: [-2.5, 118],
    zoom: 5
  },

  dki: {
    name: "DKI Jakarta",
    center: [-6.20, 106.84],
    zoom: 10,

    cities: {

      jakarta_pusat: {
        name: "Central Jakarta",
        center: [-6.1754, 106.8272],
        zoom: 12
      },

      jakarta_utara: {
        name: "North Jakarta",
        center: [-6.1384, 106.8637],
        zoom: 12
      },

      jakarta_barat: {
        name: "West Jakarta",
        center: [-6.1683, 106.7588],
        zoom: 12
      },

      jakarta_selatan: {
        name: "South Jakarta",
        center: [-6.2615, 106.8106],
        zoom: 12
      },

      jakarta_timur: {
        name: "East Jakarta",
        center: [-6.2250, 106.9004],
        zoom: 12
      }

    }
  },

  jabar: {
    name: "West Java",
    center: [-6.90, 107.60],
    zoom: 8,

    cities: {

      bandung: {
        name: "Bandung",
        center: [-6.9175, 107.6191],
        zoom: 12
      },

      bogor: {
        name: "Bogor",
        center: [-6.5950, 106.8166],
        zoom: 12
      },

      depok: {
        name: "Depok",
        center: [-6.4025, 106.7942],
        zoom: 12
      },

      bekasi: {
        name: "Bekasi",
        center: [-6.2383, 106.9756],
        zoom: 12
      }

    }
  },

  banten: {
    name: "Banten",
    center: [-6.40, 106.10],
    zoom: 9,

    cities: {

      tangerang: {
        name: "Tangerang",
        center: [-6.1783, 106.6319],
        zoom: 12
      },

      tangsel: {
        name: "South Tangerang",
        center: [-6.2886, 106.7179],
        zoom: 12
      }

    }
  },

  jateng: {
    name: "Central Java",
    center: [-7.15, 110.15],
    zoom: 8,

    cities: {

      semarang: {
        name: "Semarang",
        center: [-6.9667, 110.4167],
        zoom: 12
      },

      surakarta: {
        name: "Surakarta",
        center: [-7.5755, 110.8243],
        zoom: 12
      }

    }
  },

  jatim: {
    name: "East Java",
    center: [-7.54, 112.24],
    zoom: 8,

    cities: {

      surabaya: {
        name: "Surabaya",
        center: [-7.2575, 112.7521],
        zoom: 12
      },

      malang: {
        name: "Malang",
        center: [-7.9666, 112.6326],
        zoom: 12
      }

    }
  },

  bali: {
    name: "Bali",
    center: [-8.4095, 115.1889],
    zoom: 9,

    cities: {

      denpasar: {
        name: "Denpasar",
        center: [-8.6705, 115.2126],
        zoom: 12
      }

    }
  }

};

// Demo reports do not represent surveillance findings.
const reports = [

  {
    province: "dki",
    city: "jakarta_timur",

    lat: -6.225,
    lng: 106.900,

    total: 100,
    verified: 62,
    pending: 25,
    reported: 13
  },

  {
    province: "dki",
    city: "jakarta_selatan",

    lat: -6.261,
    lng: 106.811,

    total: 72,
    verified: 39,
    pending: 21,
    reported: 12
  },

  {
    province: "jabar",
    city: "bandung",

    lat: -6.917,
    lng: 107.619,

    total: 88,
    verified: 48,
    pending: 24,
    reported: 16
  },

  {
    province: "jabar",
    city: "bogor",

    lat: -6.595,
    lng: 106.817,

    total: 46,
    verified: 21,
    pending: 15,
    reported: 10
  },

  {
    province: "jabar",
    city: "depok",

    lat: -6.403,
    lng: 106.794,

    total: 61,
    verified: 31,
    pending: 18,
    reported: 12
  },

  {
    province: "banten",
    city: "tangerang",

    lat: -6.178,
    lng: 106.632,

    total: 53,
    verified: 26,
    pending: 17,
    reported: 10
  },

  {
    province: "jateng",
    city: "semarang",

    lat: -6.967,
    lng: 110.417,

    total: 34,
    verified: 15,
    pending: 12,
    reported: 7
  },

  {
    province: "jatim",
    city: "surabaya",

    lat: -7.258,
    lng: 112.752,

    total: 67,
    verified: 35,
    pending: 19,
    reported: 13
  },

  {
    province: "bali",
    city: "denpasar",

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

function getRadius(total) {

  return Math.max(
    12,
    Math.min(32, 10 + total * 0.20)
  );

}

const reportLayer = map ? L.layerGroup().addTo(map) : null;

const provinceFilter =
  document.getElementById("provinceFilter");

const cityFilter =
  document.getElementById("cityFilter");


function getCityName(province, city) {

  if (
    areas[province] &&
    areas[province].cities &&
    areas[province].cities[city]
  ) {

    return areas[province].cities[city].name;

  }

  return city;

}

function getProvinceName(province) {

  if (areas[province]) {
    return areas[province].name;
  }

  return province;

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
        SUSPECTED VECTOR REPORTS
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
        <strong>${report.pending}</strong>
      </div>

      <div>
        Reported Only:
        <strong>${report.reported}</strong>
      </div>

      <div class="report-popup-share">
        Verified proportion:
        <strong>${verifiedPercentage}%</strong>
      </div>

    </div>

  `;

}

function getFilteredReports() {

  const province =
    provinceFilter.value;

  const city =
    cityFilter.value;

  return reports.filter(report => {

    const provinceMatch =
      province === "all" ||
      report.province === province;

    const cityMatch =
      city === "all" ||
      report.city === city;

    return provinceMatch && cityMatch;

  });

}

function drawReports() {

  const filteredReports =
    getFilteredReports();

  updateSummary(filteredReports);
  updateReportTable(filteredReports);
  renderRanking(filteredReports);
  if (!reportLayer) return;

  reportLayer.clearLayers();
  filteredReports.forEach(report => {

    const color =
      getDensityColor(report.total);

    const circle =
      L.circleMarker(
        [report.lat, report.lng],
        {
          radius: getRadius(report.total),

          fillColor: color,
          color: "#ffffff",

          weight: 2,

          opacity: 1,
          fillOpacity: 0.78
        }
      );

    circle.bindPopup(
      createPopup(report)
    );

    circle.addTo(reportLayer);
    const marker = circle.getElement();
    const city = getCityName(report.province, report.city);
    marker.setAttribute("role", "button");
    marker.setAttribute("tabindex", "0");
    marker.setAttribute("aria-label", `${city}, ${report.total} reports`);
    marker.setAttribute("aria-expanded", "false");
    circle.on("popupopen", () => marker.setAttribute("aria-expanded", "true"));
    circle.on("popupclose", () => marker.setAttribute("aria-expanded", "false"));
    marker.addEventListener("focus", () => {
      map.panInside(circle.getLatLng(), { padding: [40, 40], animate: false });
    });
    marker.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        L.DomEvent.stop(event);
        circle.togglePopup();
      } else if (event.key === "Escape") {
        L.DomEvent.stop(event);
        circle.closePopup();
      }
    });

  });
}

function updateReportTable(filteredReports) {
  const rows = document.getElementById("report-rows");
  rows.replaceChildren();
  rows.closest("details").hidden = false;

  if (!filteredReports.length) {
    const cell = rows.insertRow().insertCell();
    cell.colSpan = 5;
    cell.textContent = "No demonstration reports for this area.";
    return;
  }

  for (const report of filteredReports) {
    const row = rows.insertRow();
    const city = document.createElement("th");
    city.scope = "row";
    city.textContent = getCityName(report.province, report.city);
    row.append(city);
    for (const key of ["total", "verified", "pending", "reported"]) {
      row.insertCell().textContent = report[key];
    }
  }
}

function updateSummary(filteredReports) {

  const totals =
    filteredReports.reduce(

      (acc, report) => {

        acc.total += report.total;
        acc.verified += report.verified;
        acc.pending += report.pending;
        acc.reported += report.reported;

        return acc;

      },

      {
        total: 0,
        verified: 0,
        pending: 0,
        reported: 0
      }

    );

  document.getElementById("totalReports").textContent =
    totals.total;

  document.getElementById("verifiedReports").textContent =
    totals.verified;

  document.getElementById("pendingReports").textContent =
    totals.pending;

  document.getElementById("reportedOnly").textContent =
    totals.reported;

  const percentage = value => {

    if (totals.total === 0) {
      return 0;
    }

    return Math.round(
      value / totals.total * 100
    );

  };

  document.getElementById(
    "verifiedPercent"
  ).textContent =
    `${percentage(totals.verified)}% of reports`;

  document.getElementById(
    "pendingPercent"
  ).textContent =
    `${percentage(totals.pending)}% of reports`;

  document.getElementById(
    "reportedPercent"
  ).textContent =
    `${percentage(totals.reported)}% of reports`;

}

function updateCityOptions() {

  const province =
    provinceFilter.value;

  cityFilter.innerHTML =
    '<option value="all">All Cities / Regencies</option>';

  if (
    province !== "all" &&
    areas[province] &&
    areas[province].cities
  ) {

    Object.entries(
      areas[province].cities
    ).forEach(([key, city]) => {

      const option =
        document.createElement("option");

      option.value = key;
      option.textContent = city.name;

      cityFilter.appendChild(option);

    });

  }

}

function updateSelectedArea() {

  const province =
    provinceFilter.value;

  const city =
    cityFilter.value;

  let label = "Indonesia";

  if (
    province !== "all" &&
    city === "all"
  ) {

    label =
      areas[province].name;

  }

  if (
    province !== "all" &&
    city !== "all"
  ) {

    label =
      `${areas[province].cities[city].name}, ${areas[province].name}`;

  }

  document.getElementById(
    "selectedArea"
  ).textContent = label;

}

const provinces = [...new Set(reports.map(report => report.province))];
const atlasLink = document.getElementById('province-link');
let currentProvince = 0;
let metric = 'total';

function showProvince(index) {
  currentProvince = (index + provinces.length) % provinces.length;
  const province = provinces[currentProvince];
  const total = reports.filter(r => r.province === province).reduce((sum, r) => sum + r.total, 0);
  atlasLink.querySelector('span').textContent = getProvinceName(province);
  atlasLink.querySelector('strong').textContent = total + ' demo reports →';
  for (const item of document.querySelectorAll('.atlas-chart [data-area]')) {
    item.classList.toggle('active', item.dataset.area === province);
  }
}

function setupAtlas() {
  const pins = document.querySelector('.atlas-pins');
  const labels = document.querySelector('.atlas-labels');
  const anchors = { dki: [135, 30], jabar: [208, 180], banten: [47, 161],
    jateng: [319, 107], jatim: [466, 92], bali: [573, 269] };
  function svg(parent, tag, attrs) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent.append(element);
    return element;
  }
  for (const province of provinces) {
    const [x, y] = anchors[province];
    const [lat, lng] = areas[province].center;
    const label = svg(labels, 'g', { 'data-area': province });
    svg(label, 'path', { d: 'M' + x + ' ' + (y + (y < 120 ? 10 : -16)) +
      ' L' + ((lng - 105) * 56 + 26) + ' ' + ((-lat - 5.6) * 56 + 50) });
    svg(label, 'text', { x, y }).textContent = getProvinceName(province);
  }
  for (const r of reports) {
    const pin = svg(pins, 'g', { 'data-area': r.province,
      transform: 'translate(' + ((r.lng - 105) * 56 + 26) + ' ' + ((-r.lat - 5.6) * 56 + 50) + ')' });
    svg(pin, 'circle', { r: 12, class: 'outer-ring' });
    svg(pin, 'circle', { r: 5 });
  }
  document.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => showProvince(currentProvince + Number(button.dataset.step)));
  });
  atlasLink.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    selectArea(provinces[currentProvince]);
  });
  showProvince(0);
  atlasLink.closest('figcaption').hidden = false;
}

function renderRanking(filtered) {
  const list = document.getElementById('ranking-list');
  const byShare = metric === 'verified';
  const value = r => byShare ? 100 * r.verified / r.total : r.total;
  const sorted = [...filtered].sort((a, b) => value(b) - value(a));
  list.replaceChildren();
  if (!sorted.length) {
    list.textContent = 'No demonstration reports for this area.';
    return;
  }
  for (const report of sorted) {
    const button = document.createElement('button');
    button.type = 'button';
    const name = document.createElement('span');
    name.textContent = getCityName(report.province, report.city);
    const bar = document.createElement('meter');
    bar.max = byShare ? 100 : Math.max(...reports.map(r => r.total));
    bar.value = value(report);
    bar.setAttribute('aria-hidden', 'true');
    const amount = document.createElement('strong');
    amount.textContent = byShare ? value(report).toFixed(1) + '%' : report.total;
    button.append(name, bar, amount);
    button.addEventListener('click', () => {
      selectArea(report.province, report.city);
      cityFilter.focus();
    });
    list.append(button);
  }
}

function updateMapView() {
  if (!map) return;
  map.stop();
  const filtered = getFilteredReports();
  if (filtered.length > 1) {
    map.fitBounds(filtered.map(r => [r.lat, r.lng]), { padding: [36, 36], maxZoom: 11, animate: false });
  } else {
    const area = areas[provinceFilter.value] || areas.indonesia;
    const location = area.cities?.[cityFilter.value] || area;
    map.setView(location.center, location.zoom, { animate: false });
  }
}

function selectArea(province, city = 'all') {
  provinceFilter.value = province;
  updateCityOptions();
  cityFilter.value = city;
  updateSelectedArea();
  drawReports();
  updateMapView();
}

provinceFilter.addEventListener('change', () => selectArea(provinceFilter.value));
cityFilter.addEventListener('change', () => selectArea(provinceFilter.value, cityFilter.value));
document.querySelector('.reset-view').addEventListener('click', () => selectArea('all'));
const metrics = document.querySelectorAll('[data-metric]');
metrics.forEach(button => button.addEventListener('click', () => {
  metric = button.dataset.metric;
  metrics.forEach(item => item.setAttribute('aria-pressed', item === button));
  renderRanking(getFilteredReports());
}));

setupAtlas();
selectArea('all');
