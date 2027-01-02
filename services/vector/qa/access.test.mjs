import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import sharp from 'sharp';
import {handler,production} from '../server.mjs';
import {fixture} from './fixture.mjs';
import {atlas} from '../atlas.mjs';
import {enableWorkspace} from '../page.mjs';
import {supabaseAuth} from '../identity.mjs';
import {prepare} from '../photos.mjs';

let ctx,server,api,reporter,reviewer,other,picture,reads=0;
const origin='http://127.0.0.1:18666';
async function call(path,token,body,source=origin){
  const headers={Origin:source};
  if(token)headers.Authorization='Bearer '+token;
  if(body)headers['Content-Type']='application/json';
  const res=await fetch(api+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  const content=res.headers.get('content-type')==='image/webp'?Buffer.from(await res.arrayBuffer()):await res.json();
  return {status:res.status,content};
}
const report=()=>({kind:'larvae',date:new Date(Date.now()-86400000).toISOString().slice(0,10),
  key:crypto.randomUUID(),city:'31.75',lat:-6.2,lng:106.8,notes:'Private QA note',consent:true});
before(async()=>{
  ctx=await fixture(origin);
  const read=ctx.summary;
  ctx.summary=p=>{reads++;return read(p);};
  server=createServer(handler(ctx)).listen(0,'127.0.0.1');
  await once(server,'listening');
  api='http://127.0.0.1:'+server.address().port+'/vector-api';
  [reporter,reviewer,other]=await Promise.all(['reporter','reviewer','other'].map(async demo=>(await call('/login',null,{demo})).content.token));
  const raw=await sharp({create:{width:2000,height:1400,channels:3,background:'#66a090'}})
    .withExif({IFD0:{Copyright:'Sample only'}}).jpeg().toBuffer();
  assert.ok((await sharp(raw).metadata()).exif);
  picture=raw.toString('base64');
});
after(async()=>{server?.close();await ctx?.db.close();});

test('production rejects preview login, untrusted endpoints and missing credentials',async()=>{
  assert.throws(()=>production({}));
  assert.throws(()=>production({VECTOR_DB_URL:'postgres://vector_api_login:test@wrong.invalid/postgres',
    VECTOR_STORAGE_SECRET:'dummy',VECTOR_PUBLISHABLE_KEY:'dummy'}),/Unexpected database/);
  assert.throws(()=>enableWorkspace('', '/vector-api'));
  await assert.rejects(supabaseAuth('https://example.invalid','').login({demo:'reviewer'}),{status:400});
  await assert.rejects(ctx.transaction({id:crypto.randomUUID()},async()=>{}),{status:403});
  assert.equal((await call('/mine')).status,401);
  assert.equal((await call('/me','expired')).status,401);
  assert.equal((await call('/mine',reporter,null,'https://example.invalid')).status,403);
  assert.equal((await call('/review?status=reported',reporter)).status,403);
  assert.equal((await call('/observations',reviewer,report())).status,403);
});

test('all regions and RLS with client roles denied by default',async()=>{
  const {rows:[stats]}=await ctx.db.query(`select (select count(*) from bromo_vector.provinces) as p,
    (select count(*) from bromo_vector.cities) as c,
    (select count(*) from pg_class where relnamespace='bromo_vector'::regnamespace and relkind='r' and relrowsecurity) as secured`);
  assert.deepEqual(Object.values(stats).map(Number),[38,514,8]);
  for(const role of ['anon','authenticated','service_role','vector_atlas']){
    await assert.rejects(ctx.db.transaction(async db=>{
      await db.query('set local role '+role);
      await db.query('select id from bromo_vector.observations');
    }),{code:'42501'});
  }
  await assert.rejects(ctx.transaction({id:ctx.users.reporter,reviewer:true},async()=>{}),{status:403});
});

test('twenty concurrent reads share one aggregate query and exclude private fields',async t=>{
  const start=performance.now();
  const result=await Promise.all(Array.from({length:20},()=>call('/atlas?period=all')));
  t.diagnostic('20 local responses in '+Math.round(performance.now()-start)+' ms');
  assert.equal(reads,1);
  for(const {content,status} of result){
    assert.equal(status,200);
    assert.equal(content.rows.length,9);
    for(const row of content.rows){
      assert.deepEqual(Object.keys(row).sort(),['city','pending','province','reported','total','verified']);
      assert.equal(row.total,row.reported+row.pending+row.verified);
    }
  }
  const count=data=>data.rows.reduce((n,r)=>n+r.total,0);
  const totals=await Promise.all(['30','90','365','all'].map(async p=>count((await call('/atlas?period='+p)).content)));
  assert.ok(totals.every((n,i)=>!i||totals[i-1]<=n)&&totals[0]<totals[3]);
  assert.equal((await call('/atlas?period=0')).status,400);
});

test('publication requires an explicit release',async()=>{
  const published=(period='all')=>ctx.db.transaction(async db=>{
    await db.query('set local role vector_atlas');
    return atlas(db,period,false);
  });
  assert.deepEqual((await published()).rows,[]);
  assert.equal((await published()).hasReleases,false);
  assert.equal((await published()).publishedAt,null);
  await ctx.db.query("insert into bromo_vector.releases(period,city,reported,pending,verified) values('all','31.75',0,0,17)");
  assert.deepEqual((await published()).rows.map(r=>r.total),[17]);
  assert.equal((await published('30')).hasReleases,true);
  assert.ok(Number.isFinite(Date.parse((await published()).publishedAt)));
  assert.deepEqual((await published('30')).publishedAt,(await published()).publishedAt);
  assert.deepEqual((await published('30')).rows,[]);
  await ctx.db.query('update bromo_vector.release_state set withdrawn=true');
  const held = await published();
  assert.equal(held.withdrawn,true);
  assert.equal(held.hasReleases,true);
  assert.equal(held.publishedAt,null);
  assert.deepEqual(held.rows,[]);
  await ctx.db.query('update bromo_vector.release_state set withdrawn=false');
});

test('reject missing consent, unknown area, invalid date, coordinate and unsafe image',async()=>{
  for(const change of [{consent:false},{city:['31.75']},{city:'99.99'},{date:'2024-02-30'},{date:'2999-02-01'},{lat:null}])
    assert.equal((await call('/observations',other,{...report(),...change})).status,400);
  await assert.rejects(prepare(Buffer.from('sample.txt').toString('base64')),{status:415});
  await assert.rejects(prepare('0'.repeat(8388609)),{status:413});
  await assert.rejects(prepare('abc'),{status:400});
});

test('idempotent private photo, owner isolation, EXIF removal and review conflict',async()=>{
  const data={...report(),photo:picture,reporter_id:ctx.users.other,status:'verified'};
  const saved=await call('/observations',reporter,data);
  assert.equal(saved.status,200);
  const {id}=saved.content;
  assert.deepEqual(await call('/observations',reporter,data),saved);
  assert.equal(ctx.files.size,1);
  assert.equal((await call('/observations',other,data)).status,409);
  const path='/photos/'+id;
  assert.equal((await call(path)).status,401);
  assert.equal((await call(path,other)).status,404);
  assert.equal((await call('/mine',other)).content.some(x=>x.id===id),false);
  const hidden=await ctx.transaction({id:ctx.users.other},async db=>db.query('select id from bromo_vector.observations where id=$1',[id]));
  assert.equal(hidden.rows.length,0);
  const photo=(await call(path,reporter)).content;
  assert.deepEqual((await call(path,reviewer)).content,photo);
  const meta=await sharp(photo).metadata();
  assert.equal(meta.exif,undefined);assert.equal(meta.width,1600);assert.equal(meta.format,'webp');
  const mine=async()=> (await call('/mine',reporter)).content.find(x=>x.id===id);
  assert.equal((await mine()).status,'reported');
  const review='/review/'+id;
  assert.equal((await call(review,reporter,{version:'0',status:'pending'})).status,403);
  assert.equal((await call(review,reviewer,{version:'0',status:'verified'})).status,409);
  assert.equal((await call(review,reviewer,{version:'0',status:'pending'})).status,200);
  const {version}=await mine();
  const results=await Promise.all(['verified','rejected'].map(status=>call(review,reviewer,{version,status})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await mine()).status,results.find(r=>r.status===200).content.status);
});

test('storage failure rolls back database and removes staged object',async()=>{
  const data={...report(),photo:picture};
  const original=ctx.photos.save;
  ctx.photos.save=async(...args)=>{await original(...args);throw Error('private provider information');};
  try{
    const reply=await call('/observations',reporter,data);
    assert.equal(reply.status,503);
    assert.ok(!JSON.stringify(reply).includes('provider'));
    assert.equal(ctx.files.size,1);
    assert.equal((await ctx.db.query('select id from bromo_vector.observations where submission_id=$1',[data.key])).rows.length,0);
  }finally{ctx.photos.save=original;}
});
test('the request limit is enforced for repeated sign-in attempts',async()=>{
  let response;
  for(let i=0;i<11;i++)response=await call('/login',null,{demo:'reporter'});
  assert.equal(response.status,429);
});
