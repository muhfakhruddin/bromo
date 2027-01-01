import {Buffer} from 'node:buffer';
import {fail} from './atlas.mjs';

export function privateStorage(origin, secret, prepare, mime) {
  async function object(method,key,body) {
    if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(key)) fail(404,'Photo unavailable.');
    const path = '/storage/v1/object/' + (method==='GET'?'authenticated/':'') + 'vector-photos/' + key;
    const headers = {apikey:secret, 'Content-Type':method==='DELETE'?'application/json':mime};
    if (!secret.startsWith('sb_secret_')) headers.Authorization='Bearer '+secret;
    if(method==='DELETE')body=JSON.stringify({prefixes:[key]});
    const res=await fetch(origin+(method==='DELETE'?'/storage/v1/object/vector-photos':path),{method,body,headers,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!res.ok) fail(502,'Private storage unavailable.');
    if(method==='GET') return Buffer.from(await res.arrayBuffer());
    await res.body?.cancel();
  }
  return {prepare, mime, save:(key,data)=>object('POST',key,data), load:key=>object('GET',key), remove:key=>object('DELETE',key)};
}

export async function readPhoto(ctx,user,id) {
  const key=await ctx.transaction(user,async db=>{
    const {rows}=await db.query(`select p.object_key from bromo_vector.photos p
      join bromo_vector.observations o on o.id=p.observation_id
      where o.id=$1 and (o.reporter_id=$2 or $3)`,[id,user.id,user.reviewer]);
    if(!rows.length) fail(404,'Photo unavailable.');
    return rows[0].object_key;
  });
  return ctx.photos.load(key);
}
