export function locationPicker(form, preview, change) {
  const f = form.elements;
  const box = form.querySelector('.vw-picker');
  const canvas = box.querySelector('.vw-pin-map');
  const status = box.querySelector('[role=status]');
  const roads = box.querySelector('[data-roads]');
  const center = box.querySelector('[data-center]');
  let map, pin, bounds, tiles, revision = 0;
  function sync(pan = false) {
    pin?.remove();
    const point = f.lat.value && f.lng.value && f.lat.validity.valid && f.lng.validity.valid;
    status.textContent = point ? 'Pin privat ditambahkan' : 'Belum ada pin';
    if (!map || !point) return;
    const latlng = [Number(f.lat.value), Number(f.lng.value)];
    pin = L.circleMarker(latlng, {radius:8, color:'#fff', weight:3, fillColor:'#a11328',
      fillOpacity:1, interactive:false}).addTo(map);
    if (pan) map.panTo(latlng, {animate:false});
    if (!bounds.contains(latlng)) status.textContent = 'Periksa wilayah, pin berada di luar batas.';
  }
  function select({lat,lng}) {
    if (lat < -12 || lat > 7 || lng < 94 || lng > 142) {
      status.textContent = 'Pilih lokasi di Indonesia.';
      return;
    }
    change();
    f.lat.value = lat.toFixed(5);
    f.lng.value = lng.toFixed(5);
    sync();
  }
  for (const input of [f.lat,f.lng]) input.oninput = () => { change(); sync(); };
  center.onclick = () => select(map.getCenter());
  roads.onclick = () => {
    if (!map || preview || tiles) return;
    tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom:19, noWrap:true, updateWhenIdle:true
    }).addTo(map);
    roads.hidden = true;
  };
  function dispose() {
    revision++;
    map?.remove();
    map = pin = tiles = bounds = null;
    box.hidden = true;
  }
  async function draw() {
    dispose();
    if (!f.city.value) return;
    const current = revision, code = f.province.value, city = f.city.value;
    box.hidden = false;
    canvas.hidden = center.hidden = roads.hidden = true;
    status.textContent = 'Memuat wilayah…';
    try {
      await Promise.all([window.vectorMapReady(),indonesia.districts[code] || loadDistricts(code)]);
      if (current !== revision || !form.isConnected) return;
      canvas.hidden = center.hidden = false;
      roads.hidden = preview;
      map = L.map(canvas,{scrollWheelZoom:false, attributionControl:false, minZoom:4, maxZoom:19,
        zoomAnimation:false, fadeAnimation:false, doubleClickZoom:false});
      const layer = L.geoJSON(indonesia.districts[code][city].geometry, {
        interactive:false, style:{color:'#126a64',weight:2,fillOpacity:.14}
      }).addTo(map);
      bounds = layer.getBounds();
      map.fitBounds(bounds,{padding:[18,18],animate:false});
      map.on('click',e => select(e.latlng));
      sync();
    } catch {
      if (current !== revision) return;
      map?.remove();
      map = null;
      canvas.hidden = center.hidden = roads.hidden = true;
      status.textContent = 'Peta tidak tersedia. Anda tetap bisa memilih kabupaten atau kota.';
    }
  }
  function containsPin(){
    const shape=indonesia.districts[f.province.value]?.[f.city.value]?.geometry;
    if(!shape)return false;
    const x=Number(f.lng.value),y=Number(f.lat.value);
    function inside(ring){
      let hit=false;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [a,b]=ring[i], [c,d]=ring[j];
        if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
      }
      return hit;
    }
    const polygons=shape.type==='Polygon'?[shape.coordinates]:shape.coordinates;
    return polygons.some(([outer,...holes])=>inside(outer)&&!holes.some(inside));
  }
  return {draw,dispose,sync,containsPin,resize:()=>map?.invalidateSize({animate:false})};
}
