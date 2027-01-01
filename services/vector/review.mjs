import {fail} from './atlas.mjs';
import {projection} from './reports.mjs';

export function queue(ctx,user,stage) {
  if(!user.reviewer)fail(403,'Review access required.');
  if(!['reported','pending','verified','rejected'].includes(stage))fail(400,'Invalid status.');
  return ctx.transaction(user,async db => {
    const query=projection.replace('select o.id','select o.notes,o.latitude,o.longitude,o.id');
    return (await db.query(query+`
      where o.reporter_id<>$1 and coalesce(v.status,'reported')=$2
      order by o.received_at,o.id limit 30`,[user.id,stage])).rows;
  });
}

export function decide(ctx,user,id,body) {
  if(!user.reviewer)fail(403,'Review access required.');
  return ctx.transaction(user,async db=>{
    await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[id]);
    const {rows}=await db.query(projection+' where o.id=$1 and o.reporter_id<>$2',[id,user.id]);
    if(!rows.length)fail(404,'Report unavailable.');
    const current=rows[0];
    if(body.version!==current.version)fail(409,'Another reviewer updated this report. Refresh the queue.');
    const allowed={reported:['pending'],pending:['verified','rejected']};
    if(!allowed[current.status]?.includes(body.status))fail(409,'Review the current status first.');
    await db.query('insert into bromo_vector.reviews(observation_id,reviewer_id,status) values ($1,$2,$3)',
      [id,user.id,body.status]);
    return {status:body.status};
  });
}
