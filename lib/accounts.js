'use strict';
const crypto=require('node:crypto');
const random=()=>crypto.randomBytes(32).toString('hex');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const verifier=(secret,code)=>crypto.createHmac('sha256',secret).update(code).digest('hex');
function token(req,name){
 const item=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(v=>v.startsWith(name+'='));
 const value=item?.slice(name.length+1);return /^[a-f0-9]{64}$/.test(value||'')?value:null;
}
function cookie(name,value,ttl){return name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl+(process.env.DYNO?'; Secure':'')}
async function identity(db,req){
 const secret=token(req,'kinfield_login');
 if(!secret)return null;
 const r=await db.query('SELECT a.email,a.workspace_key FROM kinfield_logins l JOIN kinfield_accounts a USING(email) WHERE l.token_hash=$1 AND l.expires_at>now()',[hash(secret)]);
 return r.rows[0]||null;
}
function mailTransport(env=process.env){
 const from=env.KINFIELD_MAIL_FROM;
 if(!from)return null;
 if(env.MAILGUN_API_KEY&&env.KINFIELD_MAILGUN_DOMAIN){
  const domain=env.KINFIELD_MAILGUN_DOMAIN.toLowerCase();
  if(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)||!from.toLowerCase().endsWith('@'+domain))return null;
  return {provider:'mailgun',domain,from,key:env.MAILGUN_API_KEY};
 }
 return env.RESEND_API_KEY?{provider:'resend',from,key:env.RESEND_API_KEY}:null;
}
function domainReadiness(send=fetch){
 let cachedUntil=0,domain='',pending;
 return async function ready(transport){
  if(!transport)return false;
  if(transport.provider==='resend')return true;
  if(domain!==transport.domain||Date.now()>=cachedUntil){
   domain=transport.domain;cachedUntil=Date.now()+300000;
   pending=(async()=>{
    try{
     const result=await send('https://api.mailgun.net/v4/domains/'+domain+'/verify',{
      method:'PUT',headers:{authorization:'Basic '+Buffer.from('api:'+transport.key).toString('base64')},
      redirect:'error',signal:AbortSignal.timeout(5000)});
     if(!result.ok)return false;
     const record=await result.json();
     return record.domain?.name===transport.domain&&record.domain.state==='active';
    }catch{return false}
   })();
  }
  return pending;
 };
}
const providerReady=domainReadiness();
const mailEnabled=()=>providerReady(mailTransport());
async function sendCode(email,code,transport=mailTransport(),send=fetch){
 if(!transport)throw Error('Email delivery unavailable.');
 const message={from:transport.from,to:email,subject:'Your Kinfield sign-in code',
  text:'Your Kinfield code is '+code+'. Enter it in the browser where you requested it. It expires in 10 minutes. If you did not request it, you can ignore this email.'};
 const options={method:'POST',redirect:'error',signal:AbortSignal.timeout(10000)};
 let response;
 if(transport.provider==='mailgun'){
  const form=new FormData();for(const [key,value] of Object.entries(message))form.set(key,value);
  form.set('o:tracking','no');
  response=await send('https://api.mailgun.net/v3/'+transport.domain+'/messages',{...options,headers:{authorization:'Basic '+Buffer.from('api:'+transport.key).toString('base64')},body:form});
 }else{
  response=await send('https://api.resend.com/emails',{...options,headers:{authorization:'Bearer '+transport.key,'content-type':'application/json'},body:JSON.stringify({...message,to:[email]})});
 }
 if(!response.ok)throw Error('Email delivery unavailable.');
}
async function allowed(db,key,limit,seconds){
 const r=await db.query(`INSERT INTO kinfield_mail_limits AS m(key,hits,until_at) VALUES($1,1,now()+$2*interval '1 second')
 ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN m.until_at<=now() THEN 1 ELSE m.hits+1 END,
 until_at=CASE WHEN m.until_at<=now() THEN EXCLUDED.until_at ELSE m.until_at END
 WHERE m.until_at<=now() OR m.hits<$3 RETURNING hits`,[hash(key),seconds,limit]);
 return r.rowCount>0;
}
async function begin(db,email,ip,deliver=sendCode){
 if(typeof email!=='string'||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||/[\s,;<>\r\n]/.test(email)||email.split('@').length!==2)return {status:422,error:'Enter a valid email address.'};
 email=email.toLowerCase();
 await db.query('DELETE FROM kinfield_mail_limits WHERE until_at<=now()');
 await db.query('DELETE FROM kinfield_challenges WHERE expires_at<=now()');
 await db.query('DELETE FROM kinfield_logins WHERE expires_at<=now()');
 if(!await allowed(db,'ip:'+ip,24,3600)||!await allowed(db,'resend:'+email,1,60)||!await allowed(db,'email:'+email,6,3600)||!await allowed(db,'all',240,3600))return {status:429,error:'Please wait before requesting another code.'};
 const secret=random(),code=String(crypto.randomInt(100000000)).padStart(8,'0');
 await db.query("INSERT INTO kinfield_challenges(id,email,verifier,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[hash(secret),email,verifier(secret,code)]);
 try{await deliver(email,code)}catch{await db.query('DELETE FROM kinfield_challenges WHERE id=$1',[hash(secret)]);return {status:503,error:'Email delivery is temporarily unavailable.'}}
 return {status:200,secret};
}
async function verify(db,secret,code,guest,copy){
 const invalid={status:401,error:'Invalid or expired code. Check the latest email or request a new code.'};
 if(!secret||typeof code!=='string'||!/^\d{8}$/.test(code))return invalid;
 const client=await db.connect();
 try{
  await client.query('BEGIN');
  const row=(await client.query('UPDATE kinfield_challenges SET attempts=attempts+1 WHERE id=$1 AND expires_at>now() AND attempts<5 RETURNING email,verifier',[hash(secret)])).rows[0];
  if(!row||!crypto.timingSafeEqual(Buffer.from(row.verifier,'hex'),Buffer.from(verifier(secret,code),'hex'))){await client.query('COMMIT');return invalid}
  await client.query('DELETE FROM kinfield_challenges WHERE id=$1',[hash(secret)]);
  const key='account-'+random();
  const inserted=await client.query('INSERT INTO kinfield_accounts(email,workspace_key) VALUES($1,$2) ON CONFLICT(email) DO NOTHING RETURNING email',[row.email,key]);
  if(inserted.rowCount&&copy&&guest){
   await client.query('INSERT INTO kinfield_workspaces(session_hash,version,families) SELECT $1,version,families FROM kinfield_workspaces WHERE session_hash=$2 FOR SHARE',[key,hash(guest)]);
   await client.query('INSERT INTO kinfield_assessment_revisions(session_hash,version,recorded_at,inputs,assessment) SELECT $1,version,recorded_at,inputs,assessment FROM kinfield_assessment_revisions WHERE session_hash=$2 AND version<=(SELECT version FROM kinfield_workspaces WHERE session_hash=$1)',[key,hash(guest)]);
  }
  const login=random();
  await client.query("INSERT INTO kinfield_logins VALUES($1,$2,now()+interval '30 days')",[hash(login),row.email]);
  await client.query('COMMIT');return {status:200,login,copiedGuest:!!(inserted.rowCount&&copy&&guest)};
 }catch(err){await client.query('ROLLBACK');throw err}finally{client.release()}
}
async function authRoute(db,req,res,url,json){
 if(!db)return json(res,503,{error:'Database unavailable.'});
 const action=url.pathname;
 if(action==='/api/account'&&req.method==='GET'){
  const user=await identity(db,req);return json(res,200,{email:user?.email||null,emailEnabled:await mailEnabled()});
 }
 if(req.method!=='POST')return json(res,405,{error:'POST required.'});
 if(req.headers['content-type']?.split(';')[0]!=='application/json'||req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'Same-site JSON required.'});
 let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>2048)return json(res,413,{error:'Request too large.'});chunks.push(c)}
 let body;try{body=JSON.parse(Buffer.concat(chunks));if(!body||typeof body!=='object')throw Error()}catch{return json(res,400,{error:'Invalid request.'})}
 if(action==='/api/account/logout'){
  const login=token(req,'kinfield_login');if(login)await db.query('DELETE FROM kinfield_logins WHERE token_hash=$1',[hash(login)]);
  res.setHeader('Set-Cookie',[cookie('kinfield_login','',0),cookie('kinfield_challenge','',0)]);return json(res,200,{ok:true});
 }
 if(action==='/api/account/code'){
  if(!await mailEnabled())return json(res,503,{error:'Email sign-in is awaiting sender configuration.'});
  const ip=process.env.DYNO?(req.headers['x-forwarded-for']||'').split(',').at(-1).trim():req.socket.remoteAddress;
  const r=await begin(db,body.email,ip);
  if(r.secret)res.setHeader('Set-Cookie',cookie('kinfield_challenge',r.secret,600));
  return json(res,r.status,r.error?{error:r.error}:{ok:true});
 }
 if(action==='/api/account/verify'){
  const r=await verify(db,token(req,'kinfield_challenge'),body.code,token(req,'kinfield_session'),body.copyGuest===true);
  if(r.login)res.setHeader('Set-Cookie',[cookie('kinfield_login',r.login,2592000),cookie('kinfield_challenge','',0),...(r.copiedGuest?[cookie('kinfield_session','',0)]:[])]);
  return json(res,r.status,r.error?{error:r.error}:{ok:true});
 }
 return json(res,404,{error:'Unknown account action.'});
}
module.exports={domainReadiness,mailTransport,sendCode,authRoute,identity,token,hash,begin,verify};
