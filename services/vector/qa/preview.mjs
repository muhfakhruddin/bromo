import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {fixture} from './fixture.mjs';
import {handler} from '../server.mjs';
import {enableWorkspace} from '../page.mjs';

const port=Number(process.env.PREVIEW_PORT||18666);
const host='127.0.0.1:'+port;
const origin='http://'+host;
const api=handler(await fixture(origin));
const types={'.css':'text/css','.html':'text/html','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg',
  '.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.json':'application/json','.csv':'text/csv'};
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return res.writeHead(403).end();
  if(req.url.startsWith('/vector-api/'))return api(req,res);
  try{
    const path=new URL(req.url,origin).pathname;
    if(!/^\/bromo\/(?:[\w-]+\.html|(?:assets|products)\/[\w./-]+)$/.test(path)||path.includes('..'))throw Error();
    const mime=types[extname(path)];
    if(!mime)throw Error();
    let data=await readFile(new URL('../../../'+path.slice(7),import.meta.url));
    if(path==='/bromo/vector-web.html')data=enableWorkspace(data.toString(),'/vector-api',true);
    res.setHeader('Content-Type',mime+(mime.startsWith('text/')?'; charset=utf-8':''));
    res.end(data);
  }catch{res.writeHead(404).end();}
}).listen(port,'127.0.0.1',()=>console.log(origin+'/bromo/vector-web.html#submit-observation'));
