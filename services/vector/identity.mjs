import {fail} from './atlas.mjs';

export function supabaseAuth(origin,key) {
  async function auth(path,body,token) {
    const headers={apikey:key,'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    const res=await fetch(origin+'/auth/v1/'+path,{
      method:body?'POST':'GET',headers,body:body && JSON.stringify(body),
      redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if(res.status===429)fail(429,'Too many requests. Try again later.');
    if(!res.ok)fail(401,'Sign in again or request a new code.');
    return res.json();
  }
  return {
    async login({email,code}){
      if(typeof email!=='string' || email.length>254 || !/^\S+@\S+\.\S+$/.test(email))
        fail(400,'Enter your email address.');
      if(!code){
        await auth('otp',{email,create_user:false}).catch(e=>{if(e.status!==401)throw e;});
        return {sent:true};
      }
      if(typeof code!=='string'||!/^\d{6,10}$/.test(code))fail(400,'Invalid sign-in code.');
      const data=await auth('verify',{email,token:code,type:'email'});
      if(!data.access_token)fail(401,'Unable to sign in.');
      return {token:data.access_token};
    },
    async verify(token){
      const data=await auth('user',null,token);
      if(!data.id || data.is_anonymous || !data.email_confirmed_at)fail(401,'Verified account required.');
      return data.id;
    }
  };
}

export async function identify(ctx,authorization) {
  if(!authorization?.startsWith('Bearer '))fail(401,'Sign in to continue.');
  const id=await ctx.auth.verify(authorization.slice(7));
  const user={id,reviewer:false};
  user.reviewer=await ctx.transaction(user,async db=>{
    const result=await db.query('select user_id from bromo_vector.reviewers where user_id=$1',[id]);
    return !!result.rows.length;
  });
  return user;
}

export async function memberQuery(db,user,work) {
  await db.query('set local role vector_member');
  await db.query("select set_config('vector.actor',$1,true)",[user.id]);
  const {rows:members}=await db.query('select user_id from bromo_vector.reporters where user_id=$1 union all select user_id from bromo_vector.reviewers where user_id=$1',[user.id]);
  if(!members.length)fail(403,'Vector-Web invitation required.');
  if(user.reviewer) {
    const {rows}=await db.query('select user_id from bromo_vector.reviewers where user_id=$1',[user.id]);
    if(!rows.length)fail(403,'Review access required.');
    await db.query('set local role vector_reviewer');
  }
  return work(db);
}
