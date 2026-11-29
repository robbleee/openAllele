'use strict';
const crypto=require('node:crypto');

function mailTransport(env=process.env){
 const domain=env.KINFIELD_MAILGUN_DOMAIN?.toLowerCase();
 const from=env.KINFIELD_MAIL_FROM;
 if(!domain||!env.MAILGUN_API_KEY||!from||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(domain)||!from.toLowerCase().endsWith('@'+domain))return null;
 return {domain,from,key:env.MAILGUN_API_KEY};
}

async function sendConfirmation(email,code,transport=mailTransport(),send=fetch){
 if(!transport)throw Error('Email delivery unavailable.');
 const form=new FormData();
 form.set('from','openAllele <'+transport.from+'>');
 form.set('to',email);
 form.set('subject','Confirm your openAllele email address');
 form.set('text','Your openAllele confirmation code is '+code+'. Enter it in Account in the browser where you requested it. It expires in 10 minutes. If you did not request this code, you can ignore this email.');
 form.set('o:tracking','no');
 const response=await send('https://api.mailgun.net/v3/'+transport.domain+'/messages',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  headers:{authorization:'Basic '+Buffer.from('api:'+transport.key).toString('base64')},body:form
 });
 if(!response.ok)throw Error('Email delivery unavailable.');
}

const challengeId=secret=>'confirm-'+crypto.createHash('sha256').update(secret).digest('hex');
const digest=(secret,code)=>crypto.createHmac('sha256',secret).update(code).digest('hex');

async function issueConfirmation(db,email,deliver=sendConfirmation){
 const secret=crypto.randomBytes(32).toString('hex');
 const code=String(crypto.randomInt(100000000)).padStart(8,'0');
 await db.query('DELETE FROM kinfield_challenges WHERE expires_at<=now()');
 await db.query("INSERT INTO kinfield_challenges(id,email,verifier,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[challengeId(secret),email,digest(secret,code)]);
 try{await deliver(email,code)}catch{
  await db.query('DELETE FROM kinfield_challenges WHERE id=$1',[challengeId(secret)]);
  return {status:503,error:'The confirmation email could not be sent. Try again from Account.'};
 }
 return {status:200,secret};
}

async function confirmEmail(db,email,secret,code){
 if(!secret||typeof code!=='string'||!/^\d{8}$/.test(code))return false;
 const client=await db.connect();
 try{
  await client.query('BEGIN');
  const row=(await client.query('UPDATE kinfield_challenges SET attempts=attempts+1 WHERE id=$1 AND email=$2 AND expires_at>now() AND attempts<5 RETURNING verifier',[challengeId(secret),email])).rows[0];
  const valid=!!row&&crypto.timingSafeEqual(Buffer.from(row.verifier,'hex'),Buffer.from(digest(secret,code),'hex'));
  if(valid){
   await client.query('UPDATE kinfield_accounts SET email_confirmed_at=COALESCE(email_confirmed_at,now()) WHERE email=$1',[email]);
   await client.query('DELETE FROM kinfield_challenges WHERE id=$1',[challengeId(secret)]);
  }
  await client.query('COMMIT');return valid;
 }catch(err){await client.query('ROLLBACK');throw err}finally{client.release()}
}
module.exports={mailTransport,sendConfirmation,issueConfirmation,confirmEmail};
