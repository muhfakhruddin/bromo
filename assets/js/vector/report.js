import {locationPicker} from './picker.js';

const icons = [
  '<path d="M8 35 32 11M20 22Q0 1 7 20L20 22Q45 43 27 24ZM20 22 10 29 9 42M19 22 29 16 41 18M22 21 19 8 7 6M20 23 35 27 41 40M30 13 41 4"/><circle cx="29" cy="14" r="2.5"/>',
  '<path d="M3 12 Q9 7 16 12T30 12T45 12M12 12C3 23 28 14 22 29Q18 40 31 38M16 18 15 22M22 22 19 24M23 29 19 28M24 36 26 32"/><circle cx="34" cy="37" r="4"/>',
  '<path d="M6 14H42L39 20H9ZM10 20 14 42H34L38 20M17 25V34M23 25V36M29 25V34M23 2Q15 11 23 11Q31 11 23 2ZM5 8 9 10M38 10 42 8"/>'
];
const types = ['adult_mosquito','larvae','breeding_site'];
export const labels = ['Adult mosquito','Larvae','Breeding site'];
export const kindLabel = key => labels[types.indexOf(key)] || 'Observation';
const today = () => new Intl.DateTimeFormat('sv-SE').format();
export function composer(panel, app) {
  panel.innerHTML = `<form class="vw-form" autocomplete="off">
    <ol class="vw-steps">${['Observation','Location','Review'].map((x,i)=>'<li><span>0'+(i+1)+'</span>'+x+'</li>').join('')}</ol>
    <fieldset><legend>What did you observe?</legend>
      <div class="vw-kinds">${types.map((t,i)=>`<label><input type="radio" name="kind" value="${t}" required>
      <svg viewBox="0 0 48 48" aria-hidden="true">${icons[i]}</svg>${labels[i]}</label>`).join('')}</div>
      <label>Observation date<input name="observed" type="date" max="${today()}" value="${today()}" required></label>
      <div class="vw-notice" lang="id">
        <strong>Privasi pelapor</strong>
        <p>Foto dan pin opsional. Hindari wajah, alamat rumah, pelat kendaraan, serta nama atau nomor kontak. Cukup pilih kabupaten atau kota.</p>
        <details><summary>Siapa yang dapat melihat laporan saya?</summary>
          <p>Staf BROMO yang berwenang dapat memeriksa lokasi, catatan dan foto. Peta publik hanya memuat jumlah laporan terverifikasi yang dirilis per wilayah. Metadata foto dibuang saat diproses. Pin disimpan terpisah.</p>
          <p>Cloudflare memeriksa pengiriman untuk mencegah spam. Jika Anda memilih tampilan jalan, area peta dibagikan kepada OpenStreetMap.</p>
          <p>Usulan masa tinjau bukti sejak keputusan terakhir adalah 30 hari untuk laporan ditolak dan 90 hari untuk laporan terverifikasi. Penghapusan memerlukan tinjauan staf.</p>
          <p>Untuk koreksi atau permintaan penghapusan, <a href="about.html#research-contact" target="_blank" rel="noopener noreferrer">hubungi tim BROMO</a> dengan nomor referensi saja. Jangan kirim foto atau koordinat melalui email.</p>
        </details>
      </div>
      <div class="vw-photo"></div>
    </fieldset>
    <fieldset hidden><legend>Where was it?</legend>
      <div class="vw-pair"><label>Province<select name="province" required><option value="">Select province</option></select></label>
      <label>City or regency<select name="city" required><option value="">Select city</option></select></label></div>
      <div class="vw-picker" hidden>
        <strong>Mark the spot (optional)</strong>
        <p>Tap the map or move it with the arrow keys and use the center. Avoid identifying a home.</p>
        <div class="vw-pin-map" role="region" aria-label="Observation location"></div>
        <small>Boundaries © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></small>
        <div class="vw-pin-actions">
          <button type="button" data-center>Use map center</button>
          <button type="button" data-gps ${app.preview?'hidden':''}>Use my location</button>
          <button type="button" data-clear>Clear pin</button>
        </div>
        <p role="status"></p>
        <button type="button" data-roads>Show streets · Share the map area with OpenStreetMap</button>
      </div>
      <details><summary>Enter coordinates manually (optional)</summary>
       <div class="vw-pair"><label>Latitude<input type="number" name="lat" min="-12" max="7" step="any"></label>
       <label>Longitude<input type="number" name="lng" min="94" max="142" step="any"></label></div>
      </details>
      <label>Field notes (optional)<textarea rows="3" name="notes" maxlength="1000" placeholder="Describe the surroundings. Omit names and contact details."></textarea></label>
    </fieldset>
    <fieldset hidden><legend>Check your observation</legend><dl class="vw-recap"></dl>
      <p lang="id" class="vw-terms">Periksa lokasi dan isi laporan. Hanya jumlah per wilayah yang dipublikasikan. Foto, pin, dan catatan bersifat privat.</p>
      <label class="vw-consent" lang="id"><input type="checkbox" required name="consent">Saya setuju tim BROMO memeriksa laporan ini dan memasukkannya dalam hitungan wilayah jika terverifikasi.</label>
    </fieldset>
    <p class="vw-alert" role="status"></p>
    <div class="vw-controls"><button type="button" data-back>Back</button>
    <button type="submit" class="vw-primary">Continue →</button></div></form>`;
  const form=panel.querySelector('form'), fields=[...form.querySelectorAll('fieldset')];
  const f=form.elements, message=form.querySelector('.vw-alert');
  const back=form.querySelector('[data-back]'), next=form.querySelector('[type=submit]');
  const photo=app.photo(form.querySelector('.vw-photo'),Boolean(app.intake));
  const key=crypto.randomUUID();
  let page=0, gps=0, uncertain=false;
  for(const [code,row] of Object.entries(app.areas).sort((a,b)=>a[1].name.localeCompare(b[1].name)))
    f.province.add(new Option(row.name,code));
  f.province.onchange=()=>{
    picker.dispose();
    f.city.length=1;
    for(const [code,name] of Object.entries(app.areas[f.province.value]?.cities || {}))
      f.city.add(new Option(name,code));
    clearPin();
  };
  const picker=locationPicker(form,app.preview,()=>{gps++;message.textContent='';});
  const intake=app.intake?.(form);
  app.dispose=()=>{picker.dispose();intake?.dispose();};
  const clearPin=()=>{gps++; f.lat.value=f.lng.value='';message.textContent='';picker.sync();};
  f.city.onchange=()=>{clearPin();picker.draw();};
  form.querySelector('[data-clear]').onclick=clearPin;
  form.querySelector('[data-gps]').onclick=()=>{
    if(!navigator.geolocation || app.preview) {
      message.textContent=app.preview?'Use example coordinates only in this preview.':'Location is unavailable.';
      return;
    }
    const id=++gps;
    message.textContent='Getting location…';
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(id!==gps)return;
      f.lat.value=coords.latitude.toFixed(5);f.lng.value=coords.longitude.toFixed(5);message.textContent='';
      picker.sync(true);
    },()=>{if(id===gps)message.textContent='Location unavailable. You can continue without a pin.';},{timeout:8000});
  };
  function show(n,focus=true){
    page=n;gps++;message.textContent='';
    fields.forEach((el,i)=>{el.hidden=el.disabled=n!==i;});
    form.querySelectorAll('li').forEach((el,i)=>el.setAttribute('aria-current',n===i?'step':'false'));
    back.hidden=!n;next.textContent=n===2?'Submit report →':'Continue →';
    if(n===1)requestAnimationFrame(picker.resize);
    if(n===2) {
      intake?.show();
      f.consent.checked=false;
      const recap=form.querySelector('dl');
      recap.replaceChildren();
      for(const [name,value] of Object.entries({Observation:kindLabel(f.kind.value),Date:f.observed.value,
        Area:f.city.selectedOptions[0].text+', '+f.province.selectedOptions[0].text,
        Pin:f.lat.value?f.lat.value+', '+f.lng.value:'Not included',Photo:photo.value()?'Attached':'None',Notes:f.notes.value || 'None'})){
        const term=document.createElement('dt'),desc=document.createElement('dd');
        term.textContent=name;desc.textContent=value;recap.append(term,desc);
      }
    }
    if(focus){const heading=fields[n].querySelector('legend');heading.tabIndex=-1;heading.focus();}
  }
  back.onclick=()=>show(page-1);
  show(0,false);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(page===0 && photo.busy())return;
    if(page===1 && !!f.lat.value!==!!f.lng.value){message.textContent='Enter both coordinates or clear the pin.';return;}
    if(page<2)return show(page+1);
    if(!app.user&&!app.guest)return app.signIn();
    if(!f.consent.checked||next.disabled)return;
    next.disabled=back.disabled=true;
    message.textContent='Saving observation…';
    try{
      const send=intake?intake.send:data=>app.api.post('/observations',data);
      const saved=await send({key,kind:f.kind.value,date:f.observed.value,city:f.city.value,
        lat:f.lat.value?Number(f.lat.value):null,lng:f.lng.value?Number(f.lng.value):null,
        notes:f.notes.value,photo:photo.value(),consent:true,...(intake?{consentVersion:'vector-v1'}:{})});
      if(!form.isConnected)return;
      app.dispose();
      panel.innerHTML='<div class="vw-complete" role="status"><small>Reported</small><h3>Observation received</h3><p></p><button class="vw-primary">My reports →</button></div>';
      panel.querySelector('p').textContent='Reference '+saved.id.slice(0,8).toUpperCase()+' · Awaiting review';
      if(intake){
        panel.querySelector('button').textContent='New report →';
        const note=document.createElement('div');
        note.lang='id';
        note.className='vw-notice';
        note.textContent='Simpan nomor referensi ini untuk koreksi atau permintaan penghapusan. Laporan menunggu tinjauan. Foto dan pin tidak ditampilkan di peta publik.';
        panel.querySelector('p').after(note);
        panel.querySelector('h3').tabIndex=-1;
        panel.querySelector('h3').focus();
      }
      panel.querySelector('button').onclick=()=>app.open(intake?'new':'mine');
      app.refresh();
     }catch(error){
      if(!form.isConnected)return;
      if(intake&&(!error.status||error.status>=500||error.status===409))uncertain=true;
      next.disabled=false;
      back.disabled=uncertain;
      if(!uncertain){message.textContent=error.message;return;}
      next.textContent='Coba lagi →';
      message.lang='id';
      message.textContent=error.status===409?
        'Status belum dapat dikonfirmasi. Hubungi tim BROMO sebelum membuat laporan lain.':
        'Konfirmasi belum diterima. Tetap di halaman ini, ulangi pemeriksaan keamanan lalu coba lagi dengan laporan yang sama.';
    }
  };
}
