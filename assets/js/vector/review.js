import {kindLabel} from './report.js';
import {viewPhoto} from './photo.js';

function item(tag,text,style=''){
  const el=document.createElement(tag);
  el.className=style;
  el.textContent=text;
  return el;
}

export function records(panel,app) {
  const review=app.user.reviewer;
  panel.innerHTML=`<header><h3>${review?'Review queue':'My reports'}</h3>
    <button type="button" data-reload>Refresh</button></header>
    <div class="vw-filters"></div><p class="vw-alert" role="status"></p>
    <div class="vw-list"></div>`;
  const list=panel.querySelector('.vw-list'), note=panel.querySelector('.vw-alert');
  let stage='reported', serial=0;
  const filters=panel.querySelector('.vw-filters');
  if(review)for(const value of ['reported','pending','verified','rejected']){
    const button=item('button',value);
    button.onclick=()=>{stage=value;load();};
    filters.append(button);
  }
  function card(row){
    const article=item('article','');
    const id=row.id.slice(0,8).toUpperCase();
    const meta=item('div','', 'vw-item-meta');
    meta.append(item('small',row.status,'vw-state '+row.status),item('span',row.date+' · '+id));
    article.append(meta,item('h4',kindLabel(row.kind)),item('p',row.area));
    if(row.photo){
      const button=item('button','View private photo');
      viewPhoto(app,row.id,button);
      article.append(button);
    }
    if(review){
      const info=item('details','');
      info.append(item('summary','Field details'),item('p',row.notes||'No notes.'));
      if(row.latitude!==null)info.append(item('p',row.latitude+', '+row.longitude));
      article.append(info);
      const actions=item('div','','vw-actions');
      async function update(status){
        const version=serial;
        actions.querySelectorAll('button').forEach(el=>el.disabled=true);
        try{
          await app.api.post('/review/'+row.id,{version:row.version,status});
          if(version!==serial||!panel.isConnected)return;
          if(status==='pending')stage='pending';
          load(id+' · '+status,row.id);
          app.refresh();
        }catch(e){
          note.textContent=e.message;
          actions.querySelectorAll('button').forEach(el=>el.disabled=false);
        }
      }
      if(row.status==='reported'){
        const begin=item('button','Start review →','vw-primary');
        begin.onclick=()=>update('pending');actions.append(begin);
      }
      if(row.status==='pending'){
        for(const status of ['verified','rejected']){
          const decide=item('button',status==='verified'?'Verify':'Reject');
          decide.onclick=()=>{
            const confirm=item('button','Confirm '+(status==='verified'?'verification':'rejection'),'vw-primary');
            const cancel=item('button','Cancel');
            cancel.onclick=()=>article.replaceWith(card(row));
            confirm.onclick=()=>update(status);
            actions.replaceChildren(confirm,cancel);
            cancel.focus();
          };
          actions.append(decide);
        }
      }
      article.append(actions);
    }
    return article;
  }
  async function load(feedback='',priority=null){
    const n=++serial;
    note.classList.remove('vw-success');
    note.textContent='Loading…';list.replaceChildren();
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b.textContent===stage));
    try{
      const rows=await app.api.get(review?'/review?status='+stage:'/mine');
      if(n!==serial||!panel.isConnected)return;
      note.classList.toggle('vw-success',Boolean(feedback));
      note.textContent=feedback || (rows.length?'':'No reports here yet.');
      if(feedback){
        const index=rows.findIndex(row=>row.id===priority);
        if(index>0)rows.unshift(...rows.splice(index,1));
      }
      list.replaceChildren(...rows.map(card));
      list.scrollTop=0;
      if(rows.length===30)list.append(item('p',review?'Showing the first 30 reports.':'Showing your latest 30 reports.'));
    }catch(e){if(n===serial)note.textContent=e.message;}
  }
  panel.querySelector('[data-reload]').onclick=()=>load();
  load();
}
