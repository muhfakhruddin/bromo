import sharp from 'sharp';
import {fail} from './atlas.mjs';

const MiB = 1048576;
sharp.cache(false);
let processing = 0;

export async function prepare(data) {
  if (typeof data !== 'string' || data.length > 8*MiB) fail(413,'Choose an image up to 6 MiB.');
  if (processing >= 2) fail(429,'Photo processing is busy. Try again shortly.');
  processing++;
  try {
    const buffer = Buffer.from(data, 'base64');
    if (buffer.toString('base64') !== data) fail(400,'Invalid image.');
    const magic = buffer.subarray(0,12).toString('hex');
    if (!/^(ffd8ff|89504e470d0a1a0a|52494646.{8}57454250)/.test(magic)) fail(415,'Unsupported photo type.');
    const image = sharp(buffer, {limitInputPixels: 20000000, failOn:'warning'});
    const meta = await image.metadata();
    if (!['jpeg','png','webp'].includes(meta.format) || (meta.pages || 1) > 1)
      fail(415,'Choose a still JPEG, PNG or WebP image.');
    const normalized = await image.rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true})
      .webp({quality:84}).toBuffer();
    if(normalized.length > 2*MiB) fail(413,'The photo is still too large. Try a smaller image.');
    return normalized;
  } catch (e) {
    if (e.status) throw e;
    fail(400,'Use an undamaged image under 20 megapixels.');
  } finally { processing--; }
}

export function privateStorage(origin, secret) {
  async function object(method,key,body) {
    if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(key)) fail(404,'Photo unavailable.');
    const path = '/storage/v1/object/' + (method==='GET'?'authenticated/':'') + 'vector-photos/' + key;
    const headers = {apikey:secret, 'Content-Type':'image/webp'};
    if (!secret.startsWith('sb_secret_')) headers.Authorization='Bearer '+secret;
    const res=await fetch(origin+path,{method,body,headers,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!res.ok) fail(502,'Private storage unavailable.');
    if(method==='GET') return Buffer.from(await res.arrayBuffer());
    await res.body?.cancel();
  }
  return {prepare, save:(key,data)=>object('POST',key,data), load:key=>object('GET',key), remove:key=>object('DELETE',key)};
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
