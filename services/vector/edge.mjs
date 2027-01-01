import postgres from 'npm:postgres@3.4.7';
import jpeg from 'npm:jpeg-js@0.4.4';
import {Buffer} from 'node:buffer';
import {atlas,fail} from './atlas.mjs';
import {identify,memberQuery,supabaseAuth} from './identity.mjs';
import {summaryCache} from './cache.mjs';
import {history,submit} from './reports.mjs';
import {queue,decide} from './review.mjs';
import {privateStorage,readPhoto} from './storage.mjs';

const origin='https://muhfakhruddin.github.io';
const url=Deno.env.get('SUPABASE_URL');
if(url!=='https://edzansecbaipcmdstupo.supabase.co')throw Error('Unexpected project');
const admin=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const connection=Deno.env.get('SUPABASE_DB_URL');
if(!connection||!admin||!anon)throw Error('Missing project configuration');
const sql=postgres(connection,{prepare:false,max:2,idle_timeout:10,connect_timeout:5,ssl:'require',onnotice:()=>{}});
const auth=supabaseAuth(url,anon);
async function prepare(data){
  if(typeof data!=='string'||data.length>2796204)fail(413,'Compress your photo and retry.');
  const raw=Buffer.from(data,'base64');
  if(raw.length>2097152||raw.toString('base64')!==data||raw[0]!==255||raw[1]!==216)fail(415,'JPEG required.');
  try{
    const input=jpeg.decode(raw,{useTArray:true,tolerantDecoding:false,maxResolutionInMP:1.1,maxMemoryUsageInMB:48});
    if(input.width>1024||input.height>1024)fail(413,'Photo too large.');
    const out=jpeg.encode({width:input.width,height:input.height,data:input.data},85).data;
    if(out.length>2097152)fail(413,'Photo too large.');
    return Buffer.from(out);
  }catch(e){if(e.status)throw e;fail(400,'Use a valid still image up to 1024 pixels.');}
}
async function transaction(work){
  let ready=false;
  try{
    return await sql.begin(async t=>{
      await t.unsafe("set local statement_timeout='5s'");
      await t.unsafe("set local idle_in_transaction_session_timeout='16s'");
      const db={query:async(statement,params=[])=>({rows:await t.unsafe(statement,params)})};
      const result=await work(db);
      ready=true;
      return result;
    });
  }catch(e){if(ready)e.commitUnknown=true;throw e;}
}
const ctx={auth,photos:privateStorage(url,admin,prepare,'image/jpeg'),
  transaction:(user,work)=>transaction(db=>memberQuery(db,user,work))};
const cache=summaryCache(period=>transaction(async db=>{
  await db.query('set local role vector_atlas');
  return atlas(db,period,false);
}));
async function json(req,max=1024){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||!req.body)fail(415,'JSON required.');
  if(Number(req.headers.get('content-length'))>max)fail(413,'Request too large.');
  const parts=[];
  let size=0;
  for await(const chunk of req.body){
    if((size+=chunk.length)>max)fail(413,'Request too large.');
    parts.push(chunk);
  }
  let data;
  try{data=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{fail(400,'Invalid request.');}
  if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'Invalid request.');
  return data;
}
const limits=new Map();
function limit(key,n){
  const now=Date.now();
  if(limits.size>=1024){
    for(const [key,slot] of limits)if(slot.until<=now)limits.delete(key);
    if(limits.size>=1024&&!limits.has(key))fail(429,'Try again later.');
  }
  const v=limits.get(key);
  if(!v||now>=v.until)limits.set(key,{until:now+60000,count:1});
  else if(++v.count>n)fail(429,'Please retry later.');
}
async function route(req){
  const address=new URL(req.url);
  const path=address.pathname.replace(/^\/(?:functions\/v1\/)?vector-api(?=\/)/,'');
  const post=req.method==='POST',get=req.method==='GET';
  if(get&&path==='/atlas')return cache.get(address.searchParams.get('period'));
  if(post&&path==='/login'){
    limit('login',30);
    const data=await json(req);
    if(typeof data.email!=='string'||data.email.length>254)fail(400,'Check your email.');
    if(!data.code){
      const invited=await sql`select 1 from auth.users u where lower(u.email)=lower(${data.email}) and
        (exists(select from bromo_vector.reporters where user_id=u.id) or
         exists(select from bromo_vector.reviewers where user_id=u.id)) limit 1`;
      if(!invited.length)return {sent:true};
    }
    return auth.login(data);
  }
  const header=req.headers.get('authorization');
  if(!header||header.length>8192)fail(401,'Sign in to continue.');
  const user=await identify(ctx,header);
  limit(user.id,90);
  if(get&&path==='/me')return {reviewer:user.reviewer};
  if(get&&path==='/mine')return history(ctx,user);
  if(post&&path==='/observations'){
    if(user.reviewer)fail(403,'Reporter access required.');
    limit('submit:'+user.id,8);
    return submit(ctx,user,await json(req,2810000));
  }
  if(get&&path==='/review')return queue(ctx,user,address.searchParams.get('status'));
  const match=path.match(/^\/(photos|review)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/);
  if(match&&get&&match[1]==='photos')return readPhoto(ctx,user,match[2]);
  if(match&&post&&match[1]==='review')return decide(ctx,user,match[2],await json(req));
  fail(404,'Route unavailable.');
}
export async function handle(req){
  const headers=new Headers({'Cache-Control':'private, no-store','Content-Type':'application/json',
    'X-Content-Type-Options':'nosniff','Vary':'Origin','Referrer-Policy':'no-referrer'});
  try{
    const from=req.headers.get('origin');
    if(from&&from!==origin)fail(403,'Origin not allowed.');
    if(from)headers.set('Access-Control-Allow-Origin',origin);
    if(req.method==='OPTIONS'){
      headers.set('Access-Control-Allow-Headers','authorization, content-type');
      headers.set('Access-Control-Allow-Methods','GET, POST');
      return new Response(null,{headers,status:204});
    }
    const result=await route(req);
    if(Buffer.isBuffer(result)){
      headers.set('Content-Type',ctx.photos.mime);
      return new Response(result,{headers});
    }
    return Response.json(result,{headers});
  }catch(e){
    const safe=e instanceof Error && e.name==='VectorError' && Number.isInteger(e.status);
    return Response.json({error:safe?e.message:'Service unavailable. Please retry.'},{headers,status:safe?e.status:503});
  }
}
Deno.serve(handle);
