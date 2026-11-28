const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Pool}=require('pg');
const {begin,verify,identity}=require('../lib/accounts');
const {migrate}=require('../db/connect');
const {spawn}=require('node:child_process'),{once}=require('node:events');
test('verified workspaces follow the account across devices, keep receipts and reject stale writes',{
 skip:!process.env.KINFIELD_TEST_DATABASE_URL,timeout:30000
},async()=>{
 const db=new Pool({connectionString:process.env.KINFIELD_TEST_DATABASE_URL});
 let server;
 try{
  await migrate(db);
  server=spawn(process.execPath,[require.resolve('../server')],{env:{...process.env,PORT:'54973',DATABASE_URL:process.env.KINFIELD_TEST_DATABASE_URL},stdio:'ignore'});
  const api='http://127.0.0.1:54973/api';
  async function request(path,cookie='',body=null,method=body?'POST':'GET'){
   return fetch(api+path,{method,headers:{cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  }
  let first;for(let i=0;i<60;i++){try{first=await request('/workspace');break}catch{await new Promise(r=>setTimeout(r,50))}}
  const guest=first.headers.get('set-cookie').split(';')[0],workspace=await first.json();
  workspace.families[0].name='Account A demo';
  assert.equal((await request('/workspace',guest,workspace,'PUT')).status,200);
  const mail='account-a@example.test';
  async function challenge(email){
   let code;const r=await begin(db,email,'test',(to,c)=>{assert.equal(to,email);code=c});
   assert.equal(r.status,200);return {code,cookie:'kinfield_challenge='+r.secret,secret:r.secret};
  }
  const c=await challenge(mail);
  assert.equal((await begin(db,mail,'test',()=>{})).status,429);
  assert.equal((await request('/account/verify',c.cookie,{code:c.code==='99999999'?'00000000':'99999999'})).status,401);
  const login=await request('/account/verify',guest+'; '+c.cookie,{code:c.code,copyGuest:true});
  assert.equal(login.status,200);const session=login.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await request('/account/verify',c.cookie,{code:c.code})).status,401);
  const saved=await(await request('/workspace',session)).json();
  assert.equal(saved.account,mail);assert.equal(saved.families[0].name,'Account A demo');assert.notEqual(saved.scope,workspace.scope);
  assert.equal((await request('/assessment?revision=1',session)).status,200);
  assert.equal((await request('/workspace',session,{...workspace,version:1},'PUT')).status,409);
  await db.query('DELETE FROM kinfield_mail_limits WHERE key=$1',[crypto.createHash('sha256').update('resend:'+mail).digest('hex')]);
  const c2=await challenge(mail),next=await request('/account/verify',c2.cookie,{code:c2.code});
  const device2=next.headers.getSetCookie()[0].split(';')[0];
  assert.deepEqual(await(await request('/workspace',device2)).json(),saved);
  const other=await challenge('person-b@example.test'),r=await request('/account/verify',other.cookie,{code:other.code});
  const otherSession=r.headers.getSetCookie()[0].split(';')[0];
  assert.notEqual((await(await request('/workspace',otherSession)).json()).families[0].name,'Account A demo');
  assert.equal((await request('/assessment?revision=1',otherSession)).status,404);
  await request('/account/logout',session,{});
  assert.equal(await identity(db,{headers:{cookie:session}}),null);
  assert.equal((await(await request('/account',device2)).json()).email,mail);
  const bad=await challenge('limits@example.test');for(let i=0;i<5;i++)assert.equal((await verify(db,bad.secret,bad.code==='00000000'?'00000001':'00000000')).status,401);
  assert.equal((await verify(db,bad.secret,bad.code)).status,401);
  const expired=await challenge('expired@example.test');await db.query("UPDATE kinfield_challenges SET expires_at=now()-interval '1 minute' WHERE email=$1",['expired@example.test']);
  assert.equal((await verify(db,expired.secret,expired.code)).status,401);
 }finally{if(server&&server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}await db.end()}
});

test('Mailgun login codes use the explicitly configured sender domain',async()=>{
 const {mailTransport,sendCode}=require('../lib/accounts');
 const env={MAILGUN_API_KEY:'fixture',MAILGUN_DOMAIN:'sandbox.example'};
 assert.equal(mailTransport(env),null);
 const active={...env,KINFIELD_MAILGUN_DOMAIN:'notify.example.test',KINFIELD_MAIL_FROM:'login@notify.example.test'};
 const t=mailTransport(active);
 assert.equal(mailTransport({...active,KINFIELD_MAIL_FROM:'login@different.test'}),null);
 await sendCode('user@example.test','01234567',t,async(url,opts)=>{
  assert.equal(url,'https://api.mailgun.net/v3/notify.example.test/messages');
  assert.equal(opts.body.get('to'),'user@example.test');assert.equal(opts.body.get('from'),active.KINFIELD_MAIL_FROM);
  assert.match(opts.body.get('text'),/01234567/);assert.equal(opts.body.get('o:tracking'),'no');
  return {ok:true};
 });
 await assert.rejects(sendCode('user@example.test','01234567',t,async()=>({ok:false})));
});
test('public sign-up waits for verification of the exact configured Mailgun domain',async()=>{
 const {domainReadiness}=require('../lib/accounts'),transport={provider:'mailgun',domain:'notify.example.test',key:'fixture'};
 for(const [name,state,expected] of [[transport.domain,'unverified',false],['other.example','active',false],[transport.domain,'active',true]]){
  let calls=0;
  const ready=domainReadiness(async()=>{calls++;return {ok:true,json:async()=>({domain:{name,state}})}});
  assert.deepEqual(await Promise.all([ready(transport),ready(transport)]),[expected,expected]);assert.equal(calls,1);
 }
});
