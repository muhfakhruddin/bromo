export function guestIntake(config,preview){
  const endpoint=new URL(config.dataset.intake);
  if(endpoint.pathname!=='/api/report'||endpoint.search||endpoint.hash||
    (preview?endpoint.hostname!=='127.0.0.1':endpoint.protocol!=='https:'))throw Error('Invalid intake');
  let loaded;
  function load(){
    if(!loaded)loaded=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload=resolve;
      script.onerror=()=>{loaded=null;reject(Error());};
      document.head.append(script);
    });
    return loaded;
  }
  return function mount(form){
    const slot=document.createElement('div');
    form.querySelector('[name=consent]').closest('label').after(slot);
    let widget;
    async function show(){
      if(preview){slot.textContent='Simulasi pemeriksaan lokal';return;}
      if(widget!==undefined)return;
      slot.textContent='Memuat pemeriksaan keamanan…';
      try{
        await load();
        if(!slot.isConnected||widget!==undefined)return;
        slot.replaceChildren();
        widget=window.turnstile.render(slot,{sitekey:config.dataset.sitekey,action:'vector_report',size:'flexible'});
      }catch{slot.textContent='Pemeriksaan tidak tersedia. Kembali satu langkah dan coba lagi.';}
    }
    function dispose(){if(widget!==undefined)window.turnstile.remove(widget);widget=undefined;}
    async function send(data){
      const token=preview?'local-'+crypto.randomUUID():widget!==undefined&&window.turnstile.getResponse(widget);
      if(!token)throw Object.assign(Error('Pemeriksaan keamanan belum selesai.'),{status:403});
      try{
        const response=await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,token}),signal:AbortSignal.timeout(30000)});
        const result=await response.json();
        if(!response.ok)throw Object.assign(Error(result.error||'Report unavailable.'),{status:response.status});
        if(typeof result.id!=='string'||!/^[a-f0-9-]{36}$/.test(result.id))throw Error('Receipt unavailable.');
        return result;
      }finally{if(widget!==undefined)window.turnstile.reset(widget);}
    }
    return {show,send,dispose};
  };
}
