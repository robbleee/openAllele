'use strict';
const crypto=require('node:crypto');
const {mailTransport,issueConfirmation,confirmEmail}=require('./confirmation');
const random=()=>crypto.randomBytes(32).toString('hex');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const scrypt=require('node:util').promisify(crypto.scrypt);
function token(req,name){
 const item=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(v=>v.startsWith(name+'='));
 const value=item?.slice(name.length+1);return /^[a-f0-9]{64}$/.test(value||'')?value:null;
}
function cookie(name,value,ttl){return name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl+(process.env.DYNO?'; Secure':'')}
async function identity(db,req){
 const secret=token(req,'kinfield_login');
 if(!secret)return null;
 const r=await db.query('SELECT a.email,a.workspace_key,a.email_confirmed_at FROM kinfield_logins l JOIN kinfield_accounts a USING(email) WHERE l.token_hash=$1 AND l.expires_at>now()',[hash(secret)]);
 return r.rows[0]||null;
}
async function allowed(db,key,limit,seconds){
 const r=await db.query(`INSERT INTO kinfield_mail_limits AS m(key,hits,until_at) VALUES($1,1,now()+$2*interval '1 second')
 ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN m.until_at<=now() THEN 1 ELSE m.hits+1 END,
 until_at=CASE WHEN m.until_at<=now() THEN EXCLUDED.until_at ELSE m.until_at END
 WHERE m.until_at<=now() OR m.hits<$3 RETURNING hits`,[hash(key),seconds,limit]);
 return r.rowCount>0;
}
async function passwordSession(db,body,register,ip,guest){
 const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
 const password=body.password;
 if(email.length>254||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))return {status:422,error:'Enter a valid email address.'};
 if(typeof password!=='string'||!password.length||password.length>256||(register&&[...password].length<15))
  return {status:422,error:register?'Choose a password of 15 to 256 characters.':'Enter your password.'};
 if(!await allowed(db,'password-ip:'+ip,90,900)||!await allowed(db,'password-account:'+email,20,900))
  return {status:429,error:'Too many attempts. Try again in 15 minutes.'};
 await db.query('DELETE FROM kinfield_mail_limits WHERE until_at<=now()');
 await db.query('DELETE FROM kinfield_logins WHERE expires_at<=now()');
 const stored=register?null:(await db.query('SELECT password_hash FROM kinfield_accounts WHERE email=$1',[email])).rows[0]?.password_hash;
 const [scheme,storedSalt,storedHash]=(stored||'').split(':');
 const salt=register||!storedSalt?random():storedSalt;
 const digest=await scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
 if(!register&&(scheme!=='scrypt-v1'||!storedHash||!crypto.timingSafeEqual(Buffer.from(storedHash,'hex'),digest)))
  return {status:401,error:'Email or password is incorrect.'};
 const client=await db.connect();
 try{
  await client.query('BEGIN');
  const copy=!!(register&&guest&&body.copyGuest===true);
  const key='account-'+random();
  if(register){
   const inserted=await client.query('INSERT INTO kinfield_accounts(email,workspace_key,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING email',[email,key,'scrypt-v1:'+salt+':'+digest.toString('hex')]);
   if(!inserted.rowCount){await client.query('ROLLBACK');return {status:409,error:'This address is unavailable. Try signing in.'}}
  }
  if(copy){
   await client.query('INSERT INTO kinfield_workspaces(session_hash,version,families) SELECT $1,version,families FROM kinfield_workspaces WHERE session_hash=$2 FOR SHARE',[key,hash(guest)]);
   await client.query('INSERT INTO kinfield_assessment_revisions(session_hash,version,recorded_at,inputs,assessment) SELECT $1,version,recorded_at,inputs,assessment FROM kinfield_assessment_revisions WHERE session_hash=$2 AND version<=(SELECT version FROM kinfield_workspaces WHERE session_hash=$1)',[key,hash(guest)]);
  }
  const login=random();
  await client.query("INSERT INTO kinfield_logins VALUES($1,$2,now()+interval '30 days')",[hash(login),email]);
  await client.query('COMMIT');return {status:200,email,login,copiedGuest:copy};
 }catch(err){await client.query('ROLLBACK');throw err}finally{client.release()}
}
async function authRoute(db,req,res,url,json){
 if(!db)return json(res,503,{error:'Database unavailable.'});
 const action=url.pathname;
 if(action==='/api/account'&&req.method==='GET'){
  const user=await identity(db,req);return json(res,200,{email:user?.email||null,emailEnabled:!!mailTransport(),emailConfirmed:!!user?.email_confirmed_at,signInMethod:'password'});
 }
 if(req.method!=='POST')return json(res,405,{error:'POST required.'});
 if(req.headers['content-type']?.split(';')[0]!=='application/json'||req.headers['sec-fetch-site']==='cross-site')return json(res,403,{error:'Same-site JSON required.'});
 let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>2048)return json(res,413,{error:'Request too large.'});chunks.push(c)}
 let body;try{body=JSON.parse(Buffer.concat(chunks));if(!body||typeof body!=='object')throw Error()}catch{return json(res,400,{error:'Invalid request.'})}
 if(action==='/api/account/ai-request'){
  const user=await identity(db,req);
  if(!user)return json(res,401,{error:'Sign in again to use AI assistance.'});
  const windowSeconds=600;
  if(!await allowed(db,'ai:'+user.workspace_key,12,windowSeconds)){
   res.setHeader('Retry-After',String(windowSeconds));
   return json(res,429,{error:'AI request limit reached. Try again in 10 minutes.'});
  }
  return json(res,200,{ok:true});
 }
 if(action==='/api/account/logout'){
  const login=token(req,'kinfield_login');if(login)await db.query('DELETE FROM kinfield_logins WHERE token_hash=$1',[hash(login)]);
  res.setHeader('Set-Cookie',[cookie('kinfield_login','',0),cookie('kinfield_challenge','',0),cookie('kinfield_confirmation','',0)]);return json(res,200,{ok:true});
 }
 const ip=process.env.DYNO?(req.headers['x-forwarded-for']||'').split(',').at(-1).trim():req.socket.remoteAddress;
 async function sendCode(email){
  if(!mailTransport())return {status:503,error:'Email delivery is currently unavailable.'};
  if(!await allowed(db,'confirm:'+email,1,60)||!await allowed(db,'confirm-ip:'+ip,24,3600)||!await allowed(db,'confirm-all',240,3600))
   return {status:429,error:'Please wait before requesting another confirmation code.'};
  return issueConfirmation(db,email);
 }
 if(action==='/api/account/confirmation/send'||action==='/api/account/confirmation/check'){
  const user=await identity(db,req);
  if(!user)return json(res,401,{error:'Sign in to confirm your email address.'});
  if(user.email_confirmed_at)return json(res,200,{confirmed:true});
  if(action.endsWith('/send')){
   const result=await sendCode(user.email);
   if(result.secret)res.setHeader('Set-Cookie',cookie('kinfield_confirmation',result.secret,600));
   return json(res,result.status,result.error?{error:result.error}:{sent:true});
  }
  if(!await confirmEmail(db,user.email,token(req,'kinfield_confirmation'),body.code))
   return json(res,422,{error:'Invalid or expired code. Use the latest code requested in this browser.'});
  res.setHeader('Set-Cookie',cookie('kinfield_confirmation','',0));
  return json(res,200,{confirmed:true});
 }
 if(action==='/api/account/register'||action==='/api/account/login'){
  const r=await passwordSession(db,body,action==='/api/account/register',ip,token(req,'kinfield_session'));
  if(r.error)return json(res,r.status,{error:r.error});
  const cookies=[cookie('kinfield_login',r.login,2592000),cookie('kinfield_challenge','',0),...(r.copiedGuest?[cookie('kinfield_session','',0)]:[])];
  let confirmation;
  if(action.endsWith('/register')){
   // Registration has committed. Preserve the new session even if sending fails.
   try{
    const sent=await sendCode(r.email);
    confirmation=sent.secret?'sent':'unavailable';
    if(sent.secret)cookies.push(cookie('kinfield_confirmation',sent.secret,600));
   }catch{confirmation='unavailable'}
  }
  res.setHeader('Set-Cookie',cookies);
  return json(res,r.status,{ok:true,confirmation});
 }
 return json(res,404,{error:'Unknown account action.'});
}
module.exports={authRoute,identity,token,hash};
