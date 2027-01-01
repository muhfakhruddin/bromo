export function scheduleRefresh(app,load) {
  const dashboard=document.querySelector('#vector-dashboard');
  let visible=true, timer, busy=false, due=false;
  const interval=60000;
  function schedule(delay=interval){
    clearTimeout(timer);
    if(visible&&!document.hidden&&navigator.onLine)timer=setTimeout(run,delay);
  }
  async function run(){
    if(busy){due=true;return;}
    busy=true;
    try{await load();}
    finally{busy=false;schedule(due?500:interval);due=false;}
  }
  if('IntersectionObserver' in window){
    const watch=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      schedule(Date.now()-lastUpdate>=interval?250:interval);
    });
    watch.observe(dashboard);
  }
  let lastUpdate=Date.now();
  function resume(){schedule(Date.now()-lastUpdate>=interval?250:interval);}
  document.addEventListener('bromo:atlas',()=>{lastUpdate=Date.now();});
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('offline',()=>clearTimeout(timer));
  window.addEventListener('online',()=>schedule(300));
  window.addEventListener('pagehide',()=>clearTimeout(timer));
  window.addEventListener('pageshow',resume);
  app.refresh=()=>{if(app.preview)run();};
  schedule();
}
