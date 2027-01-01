export function client(base,preview) {
  let token='', version=0;
  async function request(path,body,signal,image=false){
    const current=version;
    const headers={};
    if(token && !path.startsWith('/atlas'))headers.Authorization='Bearer '+token;
    if(body)headers['Content-Type']='application/json';
    let res;
    try{
      res=await fetch(base+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
        signal:AbortSignal.any([AbortSignal.timeout(25000),...(signal?[signal]:[])])});
    }catch{throw Error('Connection unavailable. Please retry.');}
    if(!res.ok){
      if(res.status===401 && token && current===version)api.expired();
      const data=await res.json().catch(()=>({}));
      throw Error(data.error || 'Request unavailable.');
    }
    const result=await (image?res.blob():res.json());
    if(current!==version && !path.startsWith('/atlas'))throw Error('Session changed.');
    return result;
  }
  const api={
    preview,
    get:(path,signal)=>request(path,null,signal),
    post:(path,body)=>request(path,body),
    photo:id=>request('/photos/'+id,null,null,true),
    clear:()=>{token='';version++;},
    async login(body){
      const attempt=++version;
      const signIn=await request('/login',body);
      if(signIn.sent)return null;
      token=signIn.token;
      try{return await request('/me');}catch(e){if(attempt===version)api.clear();throw e;}
    }
  };
  return api;
}

export function access(panel,app) {
  const note=app.preview?'Try a role with synthetic reports. Do not enter personal data.':'Use your invited account. A one-time code will be sent by email.';
  panel.innerHTML=`<div class="vw-login"><small>Workspace access</small><h3>Sign in to continue</h3><p>${note}</p>
    <form>${app.preview?'<button type="button" data-as="reporter" class="vw-primary">Try as reporter</button> <button type="button" data-as="reviewer">Try as reviewer</button>':
    '<label>Email<input type="email" name="email" autocomplete="email" required></label><label hidden>Sign-in code<input name="code" inputmode="numeric" autocomplete="one-time-code" disabled required></label><button type="submit" class="vw-primary">Send code</button>'}</form>
    <p role="status" class="vw-alert"></p></div>`;
  const form=panel.querySelector('form'),message=panel.querySelector('.vw-alert');
  form.onsubmit=async e=>{
    e.preventDefault();
    if(form.getAttribute('aria-busy')==='true')return;
    form.setAttribute('aria-busy','true');
    message.textContent='Signing in…';
    try{
      const user=await app.api.login(app.preview?{demo:e.submitter.dataset.as}:Object.fromEntries(new FormData(form)));
      if(user)app.signedIn(user);
      else{
        message.textContent='Check your inbox if this account is registered.';
        form.elements.email.readOnly=true;
        form.elements.code.parentElement.hidden=false;
        form.elements.code.disabled=false;
        form.elements.code.focus();
        form.querySelector('button').textContent='Verify code';
      }
    }catch(err){message.textContent=err.message;}
    finally{form.removeAttribute('aria-busy');}
  };
  form.querySelectorAll('[data-as]').forEach(b=>b.type='submit');
}
