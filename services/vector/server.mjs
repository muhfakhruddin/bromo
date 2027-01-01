import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {Pool} from 'pg';
import {atlas,fail} from './atlas.mjs';
import {summaryCache} from './cache.mjs';
import {identify,memberQuery,supabaseAuth} from './identity.mjs';
import {history,submit} from './reports.mjs';
import {privateStorage,readPhoto} from './photos.mjs';
import {queue,decide} from './review.mjs';

async function body(req,limit) {
  if(req.headers['content-type']?.split(';')[0]!=='application/json')fail(415,'JSON required.');
  const buffers=[];
  let size=0;
  if(Number(req.headers['content-length'])>limit)fail(413,'Request too large.');
  for await(const part of req) {
    if((size+=part.length)>limit)fail(413,'Request too large.');
    buffers.push(part);
  }
  let data;
  try{data=JSON.parse(Buffer.concat(buffers).toString('utf8'));}catch{fail(400,'Invalid request.');}
  if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'Invalid request.');
  return data;
}

function throttle() {
  const slots=new Map();
  return (key,limit)=>{
    const now=Date.now();
    if(slots.size>=3000){
      for(const [k,v] of slots)if(v.until<=now)slots.delete(k);
      if(slots.size>=3000&&!slots.has(key))fail(429,'Please retry later.');
    }
    const slot=slots.get(key);
    if(!slot || slot.until<=now)slots.set(key,{count:1,until:now+60000});
    else if(++slot.count>limit)fail(429,'Please retry in a minute.');
  };
}

export function handler(ctx) {
  const cache=summaryCache(period=>ctx.summary(period));
  const limit=throttle();
  let uploading=0;
  async function route(req,res) {
    const url=new URL(req.url,'http://localhost');
    const path=url.pathname.slice('/vector-api'.length);
    const origin=req.headers.origin;
    if(origin && !ctx.origins.includes(origin))fail(403,'Origin not allowed.');
    if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods','GET, POST');
      return {};
    }
    const ip=req.socket.remoteAddress;
    limit(ip,240);
    const get=req.method==='GET',post=req.method==='POST';
    if(get&&path==='/atlas')return cache.get(url.searchParams.get('period'));
    if(post&&path==='/login'){
      limit('sign:'+ip,10);
      return ctx.auth.login(await body(req,1024));
    }
    const user=await identify(ctx,req.headers.authorization);
    if(get&&path==='/me')return {reviewer:user.reviewer};
    if(get&&path==='/mine')return history(ctx,user);
    if(post&&path==='/observations'){
      if(user.reviewer)fail(403,'Switch to a reporter account.');
      limit('new:'+user.id,8);
      if(uploading>=3)fail(429,'Report queue is busy. Retry in a moment.');
      uploading++;
      try{
        const record=await submit(ctx,user,await body(req,8*1024*1024+10000));
        if(ctx.preview)cache.clear();
        return record;
      }finally{uploading--;}
    }
    if(get&&path==='/review')return queue(ctx,user,url.searchParams.get('status'));
    const match=path.match(/^\/(photos|review)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/);
    if(match&&get&&match[1]==='photos')return readPhoto(ctx,user,match[2]);
    if(match&&post&&match[1]==='review'){
      const result=await decide(ctx,user,match[2],await body(req,1024));
      if(ctx.preview)cache.clear();
      return result;
    }
    fail(404,'Route unavailable.');
  }
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Vary','Origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type','application/json');
    try {
      if(!req.url.startsWith('/vector-api/'))fail(404,'Route unavailable.');
      const result=await route(req,res);
      if(Buffer.isBuffer(result)){
        res.setHeader('Content-Type','image/webp');
        res.end(result);
      }else res.end(JSON.stringify(result));
    }catch(e){
      const safe=Number.isInteger(e.status)&&e.status>=400&&e.status<600;
      res.statusCode=safe?e.status:503;
      res.end(JSON.stringify({error:safe?e.message:'Service unavailable. Please retry.'}));
    }
  };
}

export function production(env){
  const origin='https://edzansecbaipcmdstupo.supabase.co';
  if(!env.VECTOR_DB_URL||!env.VECTOR_PUBLISHABLE_KEY||!env.VECTOR_STORAGE_SECRET)
    throw Error('Missing private server configuration');
  const connection=new URL(env.VECTOR_DB_URL);
  if(!['postgres:','postgresql:'].includes(connection.protocol) || !connection.password ||
      !/^vector_api_login(?:\.edzansecbaipcmdstupo)?$/.test(connection.username)||connection.search)throw Error('Use a dedicated login without URL options');
  const direct=connection.hostname==='db.edzansecbaipcmdstupo.supabase.co' && connection.username==='vector_api_login';
  const pooled=connection.hostname.endsWith('.pooler.supabase.com') && connection.username==='vector_api_login.edzansecbaipcmdstupo';
  if(!direct && !pooled)throw Error('Unexpected database project');
  const pool=new Pool({connectionString:connection.href,ssl:{rejectUnauthorized:true},
    max:4,connectionTimeoutMillis:4000,idleTimeoutMillis:20000});
  pool.on('error',()=>console.error('Vector connection closed'));
  async function tx(work){
    const db=await pool.connect();
    let committing=false,discard=false;
    try{
      await db.query('begin');
      await db.query("set local statement_timeout='5s'");
      const result=await work(db);
      committing=true;
      await db.query('commit');
      return result;
    }catch(e){
      if(committing)e.commitUnknown=true;
      try{await db.query('rollback');}catch{discard=true;}
      throw e;
    }finally{db.release(discard);}
  }
  return {
    preview:false,origins:['https://muhfakhruddin.github.io'],
    photos:privateStorage(origin,env.VECTOR_STORAGE_SECRET),
    auth:supabaseAuth(origin,env.VECTOR_PUBLISHABLE_KEY),
    summary:period=>tx(async db=>{await db.query('set local role vector_atlas');return atlas(db,period,false);}),
    transaction:(user,work)=>tx(db=>memberQuery(db,user,work))
  };
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=createServer(handler(production(process.env)));
  server.requestTimeout=20000;
  server.listen(Number(process.env.PORT||8080),'127.0.0.1');
}
