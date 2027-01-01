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

import {privateStorage as storage} from './storage.mjs';
export {readPhoto} from './storage.mjs';
export const privateStorage=(origin,key)=>storage(origin,key,prepare,'image/webp');
