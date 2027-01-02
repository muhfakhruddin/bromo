import {guestIntake} from './guest.js';
import {client,access} from './access.js';
import {dashboard} from './dashboard.js';
import {scheduleRefresh} from './refresh.js';
import {composer} from './report.js';
import {records} from './review.js';
import {attachPhoto} from './photo.js';

const config=document.querySelector('meta[name="vector-api"]');
if(config && typeof indonesia!=='undefined'){
  const root=document.querySelector('#submit-observation .form-columns');
  const preview=config.dataset.mode==='preview' && location.hostname==='127.0.0.1';
  const intake=config.dataset.intake?guestIntake(config,preview):null;
  const guest=!!intake;
  const api=client(config.content,preview);
  const app={api,preview,guest,intake,areas:indonesia.provinces,photo:attachPhoto,user:null};
  await init();

  async function init(){
    const form=root.querySelector('.vector-form-preview');
    root.classList.add('vw-workspace');
    const side=root.firstElementChild;
    side.classList.add('vw-side');
    if(guest){
      side.lang='id';
      side.querySelector('h2').textContent='Laporkan temuan Anda.';
      const label=side.querySelector('.guide-label');
      if(label)label.textContent='04  ·  Laporan masyarakat';
    }
    root.querySelector('.field-checklist').remove();
    const intro=side.querySelector('.model-text');
    intro.textContent=guest?'Laporkan nyamuk, jentik, atau tempat berkembang biak. Tim BROMO akan memeriksa laporan sebelum memasukkannya dalam hitungan wilayah.':'Record a suspected mosquito, larvae or breeding site. The research team reviews submissions before publication.';
    side.insertAdjacentHTML('beforeend',`
      <div class="vw-plate" aria-hidden="true">
        <svg viewBox="0 0 400 192" fill="none">
          <defs><pattern id="vw-dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1" fill="#dab398" opacity=".55"/></pattern></defs>
          <path fill="url(#vw-dots)" d="M0 0h400v192H0z"/>
          <g stroke="#efc1a2" stroke-width=".8">${Array.from({length:19},(_,i)=>`<path d="M-5 ${87+i*5} C92 ${-80+i*11} 136 ${178+i*4} 246 ${70+i*4} S343 ${46+i*8} 410 ${5+i*9}"/>`).join('')}</g>
          <path d="M41 100Q96 135 168 88T304 61" stroke="#fffaf1" stroke-width="1.6" stroke-dasharray="4 5"/>
          <g fill="#fbd6b8" stroke="#6a1725" stroke-width="3"><circle cx="41" cy="100" r="6"/><circle cx="168" cy="88" r="6"/></g>
          <g transform="translate(304 61)" stroke="#ffebdc"><circle r="30" class="vw-ripple"/><circle r="18"/><circle r="6" fill="#fff8ee"/><path d="M-42 0H-11M42 0H11M0 -42V-11M0 42V11"/></g>
        </svg>
      </div>
      <div class="vw-privacy"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
      <span>${preview?'Pratinjau lokal · Data sintetis':'Lokasi dan foto privat'}<small>${preview?'Gunakan data contoh. Data tidak dikirim ke Supabase.':'Hanya jumlah per wilayah yang tampil di peta.'}</small></span></div>`);
    root.querySelector('.report-loading')?.remove();
    form.hidden=false;
    form.className='vw-main';
    form.innerHTML='<div class="vw-bar"></div><div class="vw-panel"></div>';
    const bar=form.firstChild;
    let panel=form.lastChild;
    const title=side.querySelector('h2'),originalTitle=title.textContent,originalIntro=intro.textContent;
    function open(tab) {
      if (!draft) app.dispose?.();
      const review=app.user?.reviewer;
      title.textContent=review?'Review community observations.':originalTitle;
      intro.textContent=review?'Check the location and supporting evidence before confirming or rejecting a report.':originalIntro;
      document.querySelectorAll('dialog.vw-dialog').forEach(d=>d.close());
      bar.replaceChildren();
      const next=document.createElement('div');
      next.className='vw-panel';
      panel.replaceWith(next);panel=next;
      function action(label,id,fn){
        const button=document.createElement('button');
        button.type='button';button.textContent=label;button.dataset.tab=id;
        if(tab===id)button.setAttribute('aria-current','page');
        button.onclick=fn;
        bar.append(button);
      }
      if(!app.user?.reviewer)action(guest?'Laporan baru':'New report','new',()=>{if(tab!=='new')open('new');});
      if(app.user){
        action(app.user.reviewer?'Review queue':'My reports','mine',()=>open('mine'));
        if(!guest)action(preview?'Switch role':'Sign out','out',()=>{app.user=null;api.clear();open('login');});
      }else if(!guest)action(preview?'Try a role':'Sign in','login',()=>open('login'));
      if(tab==='login')access(panel,app);
      else if(tab==='new'){
        if(!draft)composer(panel,app);
      }
      else records(panel,app);
    }
    app.open=open;
    let draft;
    app.signedIn=user=>{app.user=user;open(user.reviewer?'mine':'new');};
    app.signIn=()=>{
      const dialog=document.createElement('dialog');
      dialog.className='vw-dialog vw-panel';
      dialog.setAttribute('aria-label','Sign in to submit');
      const close=document.createElement('button');
      close.textContent='Back to report';
      close.onclick=()=>dialog.close();
      const holder=document.createElement('div');
      document.body.append(dialog);dialog.append(close,holder);
      dialog.onclose=()=>{if(!app.user)api.clear();dialog.remove();};
      const entry={...app,signedIn(user){
        if(!dialog.open){api.clear();return;}
        dialog.close();
        if(user.reviewer)return app.signedIn(user);
        draft=panel;
        app.signedIn(user);
        panel.replaceWith(draft);panel=draft;draft=null;
        panel.querySelector('.vw-alert').textContent='Signed in. Confirm to submit your report.';
      }};
      access(holder,entry);
      dialog.showModal();
    };
    api.expired=()=>{app.user=null;api.clear();open(guest?'new':'login');};
    window.addEventListener('pagehide',()=>{api.clear();app.user=null;open('new');});
    open('new');
    document.querySelectorAll('a[href="#submit-observation"]').forEach(a=>a.textContent='Report an observation');
    await dashboard(api,load=>scheduleRefresh(app,load),app.areas);
  }
}
