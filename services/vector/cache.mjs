import {fail} from './atlas.mjs';

// Only region-level summaries are shared. Private records never enter this cache.
export function summaryCache(read, lifetime=1000) {
  const entries=new Map();
  return {
    clear:()=>entries.clear(),
    async get(period){
      if(!['30','90','365','all'].includes(period))fail(400,'Invalid period.');
      const current=entries.get(period);
      if(current&&(current.until===null || current.until>Date.now()))return current.pending;
      const pending=Promise.resolve().then(()=>read(period));
      const entry={pending,until:null};
      entries.set(period,entry);
      try{
        const value=await pending;
        entry.until=Date.now()+lifetime;
        return value;
      }
      catch(e){
        if(entries.get(period)?.pending===pending)entries.delete(period);
        throw e;
      }
    }
  };
}
