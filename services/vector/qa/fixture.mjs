import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {atlas,fail} from '../atlas.mjs';
import {memberQuery} from '../identity.mjs';
import {prepare} from '../photos.mjs';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');

export async function fixture(origin){
  const db=new PGlite();
  for(const file of ['baseline.sql','../atlas.sql','../roles.sql'])await db.exec(await read(file));
  await db.exec(`create table bromo_vector.release_state(withdrawn boolean not null);
    insert into bromo_vector.release_state values(false);
    grant select(withdrawn) on bromo_vector.release_state to vector_atlas;`);
  const areas=JSON.parse((await read('../../../assets/maps/indonesia.js')).split('const indonesia = ')[1].trim().replace(/;$/,'')).provinces;
  const json=JSON.stringify(areas);
  await db.query("insert into bromo_vector.provinces select key,value->>'name' from jsonb_each($1)",[json]);
  await db.query("insert into bromo_vector.cities(code,name) select c.key,c.value from jsonb_each($1) p,jsonb_each_text(p.value->'cities') c",[json]);
  const users={reporter:crypto.randomUUID(),reviewer:crypto.randomUUID(),other:crypto.randomUUID()};
  await db.query('insert into bromo_vector.reviewers values($1)',[users.reviewer]);
  await db.query(`with added as (
    insert into bromo_vector.observations(submission_id,reporter_id,consent_at,city,observed_on,kind,notes,received_at)
    select gen_random_uuid(),$1,now(),area, (now() at time zone 'Asia/Jakarta')::date-((n*7)%400),
      (array['adult_mosquito','larvae','breeding_site'])[1+n%3],
      'Synthetic field observation',now()-interval '1 day' * ((n*7)%400)
    from (values ('31.75',72),('31.74',58),('32.73',64),('34.71',42),('35.78',38),
      ('51.71',55),('73.71',33),('12.71',52),('64.71',24)) a(area,tally),generate_series(1,tally) n
    returning id,city,observed_on)
    insert into bromo_vector.reviews(observation_id,reviewer_id,status)
    select id,$2,case when observed_on=(now() at time zone 'Asia/Jakarta')::date-14 then 'pending' else 'verified' end
    from added where observed_on<>(now() at time zone 'Asia/Jakarta')::date-7`,[users.other,users.reviewer]);
  await db.query('insert into bromo_vector.reporters values($1),($2)',[users.reporter,users.other]);
  const tokens=new Map(),files=new Map();
  return {
    db,users,files,preview:true,origins:[origin],
    transaction:(user,work)=>db.transaction(tx=>memberQuery(tx,user,work)),
    summary:period=>atlas(db,period,true),
    photos:{prepare,save:async(k,b)=>files.set(k,b),load:async k=>files.get(k),remove:async k=>files.delete(k)},
    auth:{
      async login({demo}){
        if(!Object.hasOwn(users,demo))fail(401,'Choose a preview role.');
        const token=crypto.randomUUID();
        tokens.set(token,{user:users[demo],until:Date.now()+3600000});
        return {token};
      },
      async verify(token){
        const session=tokens.get(token);
        if(!session||session.until<Date.now())fail(401,'Session expired.');
        return session.user;
      }
    }
  };
}
