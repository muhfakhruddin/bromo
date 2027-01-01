(() => {
  if(location.origin!=='https://muhfakhruddin.github.io'||location.pathname!=='/bromo/vector-web.html')return;
  const meta=document.createElement('meta');
  meta.name='vector-api';
  meta.content='https://edzansecbaipcmdstupo.supabase.co/functions/v1/vector-api';
  const intake=document.querySelector('meta[name="vector-intake"]');
  if(intake){
    meta.dataset.intake=intake.content;
    meta.dataset.sitekey=intake.dataset.sitekey;
  }
  document.head.append(meta);
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href='assets/css/vector/workspace.css';
  document.head.append(style);
  document.addEventListener('DOMContentLoaded',()=>{
    import('./workspace.js').catch(()=>{
      document.getElementById('period-note').textContent='Reports unavailable. Reload to try again.';
    });
  },{once:true});
})();
