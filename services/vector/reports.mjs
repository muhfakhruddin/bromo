import {fail} from './atlas.mjs';

const kinds = ['larvae','adult_mosquito','breeding_site'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validate(body) {
  if (!body || typeof body !== 'object' || body.consent !== true || typeof body.key !== 'string' || !uuid.test(body.key) ||
      typeof body.city !== 'string' || typeof body.date !== 'string' ||
      !kinds.includes(body.kind) || !/^\d{2}\.\d{2}$/.test(body.city) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || typeof body.notes !== 'string' ||
      body.notes.length > 1000 || body.notes.includes('\0')) fail(400,'Check the report fields and consent.');
  const day = new Date(body.date);
  const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Jayapura'}).format();
  if (body.date.startsWith('0000') || !Number.isFinite(+day) || day.toISOString().slice(0,10) !== body.date || body.date > today)
    fail(400,'Use a valid observation date.');
  const {lat,lng} = body;
  if (!(lat === null && lng === null) && !(Number.isFinite(lat) && lat >= -12 && lat <= 7 &&
    Number.isFinite(lng) && lng >= 94 && lng <= 142)) fail(400,'Check both coordinates or leave them blank.');
}

export async function submit(ctx, user, body) {
  validate(body);
  const {city,kind,key,date,notes,lat,lng} = body;
  const photo = body.photo ? await ctx.photos.prepare(body.photo) : null;
  let staged;
  try {
    return await ctx.transaction(user, async db => {
      const region = await db.query('select code from bromo_vector.cities where code=$1',[city]);
      if (!region.rows.length) fail(400,'Choose a city in the directory.');
      const inserted = await db.query(`
        insert into bromo_vector.observations
          (reporter_id,submission_id,city,observed_on,kind,latitude,longitude,notes,consent_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,now())
        on conflict(submission_id) do nothing returning id`,
        [user.id,key,city,date,kind,lat,lng,notes.trim() || null]);
      if (!inserted.rows.length) {
        const prior = await db.query('select id from bromo_vector.observations where reporter_id=$1 and submission_id=$2',[user.id,key]);
        if (!prior.rows.length) fail(409,'Start a new report.');
        return prior.rows[0];
      }
      const {id} = inserted.rows[0];
      if (photo) {
        const {rows} = await db.query(`insert into bromo_vector.photos (observation_id,mime,byte_size)
          values ($1,$3,$2) returning object_key`,[id,photo.length,ctx.photos.mime || 'image/webp']);
        staged = rows[0].object_key;
        await ctx.photos.save(staged, photo);
      }
      return {id};
    });
  } catch (e) {
    if (staged && !e.commitUnknown) await ctx.photos.remove(staged).catch(() => console.error('Photo cleanup required'));
    throw e;
  }
}

export const projection = `select o.id,o.city,c.name as area,o.kind,o.observed_on::text as date,
  coalesce(v.status,'reported') as status, coalesce(v.revision,0)::text as version,
  exists(select from bromo_vector.photos p where p.observation_id=o.id) as photo
  from bromo_vector.observations o join bromo_vector.cities c on c.code=o.city
  left join lateral (select status,revision from bromo_vector.reviews where observation_id=o.id
  order by revision desc limit 1) v on true`;

export function history(ctx,user) {
  return ctx.transaction(user,async db => (await db.query(projection+
    ' where o.reporter_id=$1 order by o.received_at desc, o.id limit 30',[user.id])).rows);
}
