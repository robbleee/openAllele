const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Pool}=require('pg');
const {identity}=require('../lib/accounts');
const {migrate}=require('../db/connect');
const {spawn}=require('node:child_process'),{once}=require('node:events');
test('password-protected workspaces follow the account across devices, keep receipts and reject stale writes',{
 skip:!process.env.KINFIELD_TEST_DATABASE_URL,timeout:30000
},async()=>{
 const db=new Pool({connectionString:process.env.KINFIELD_TEST_DATABASE_URL});
 let server;
 try{
  await migrate(db);
  server=spawn(process.execPath,[require.resolve('../server')],{env:{...process.env,PORT:'54973',MAILGUN_API_KEY:'',DATABASE_URL:process.env.KINFIELD_TEST_DATABASE_URL},stdio:'ignore'});
  const api='http://127.0.0.1:54973/api';
  async function request(path,cookie='',body=null,method=body?'POST':'GET'){
   return fetch(api+path,{method,headers:{cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  }
  let first;for(let i=0;i<60;i++){try{first=await request('/workspace');break}catch{await new Promise(r=>setTimeout(r,50))}}
  const guest=first.headers.get('set-cookie').split(';')[0],workspace=await first.json();
  workspace.families[0].name='Account A demo';
  assert.equal((await request('/workspace',guest,workspace,'PUT')).status,200);
  const mail='account-a@example.test';
  const password=' a fictional password for a test ';
  const login=await request('/account/register',guest,{email:mail,password,copyGuest:true});
  assert.equal(login.status,200);assert.equal((await login.json()).confirmation,'unavailable');const session=login.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await request('/account/register','',{email:mail,password:'different secret value'})).status,409);
  assert.equal((await request('/account/login','',{email:mail,password:'wrong'})).status,401);
  assert.equal((await request('/account/code','',{email:mail})).status,404);
  assert.equal((await request('/account/confirmation/send','',{})).status,401);
  assert.equal((await request('/account/confirmation/send',session,{})).status,503);
  assert.equal((await request('/account/confirmation/check',session,{code:'11111111'})).status,422);
  assert.equal((await(await request('/account',session)).json()).emailConfirmed,false);
  const saved=await(await request('/workspace',session)).json();
  const example=(cookie,scope)=>fetch(api+'/canrisk-example',{method:'POST',headers:{cookie,'X-Kinfield-Example':'1','X-Kinfield-Scope':scope}});
  assert.equal((await example('',saved.scope)).status,403);
  assert.equal((await example(session,workspace.scope)).status,403);
  assert.equal((await example(session,saved.scope)).status,401);
  const calculate=(cookie,scope,confirm)=>fetch(api+'/canrisk-calculate',{method:'POST',headers:{cookie,'Content-Type':'text/plain','X-Kinfield-Scope':scope,'X-Kinfield-Confirm':confirm,Authorization:'Token '+'x'.repeat(24)},body:'unreviewed text'});
  assert.equal((await calculate(session,saved.scope,'')).status,403);
  assert.equal((await calculate('',saved.scope,'send-reviewed-pedigree')).status,403);
  assert.equal((await calculate(session,workspace.scope,'send-reviewed-pedigree')).status,403);
  assert.equal((await calculate(session,saved.scope,'send-reviewed-pedigree')).status,422);
  assert.equal(saved.account,mail);assert.equal(saved.families[0].name,'Account A demo');assert.notEqual(saved.scope,workspace.scope);
  assert.equal((await request('/assessment?revision=1',session)).status,200);
  assert.equal((await request('/workspace',session,{...workspace,version:1},'PUT')).status,409);
  const next=await request('/account/login','',{email:mail.toUpperCase(),password});
  assert.equal(next.status,200);
  const device2=next.headers.getSetCookie()[0].split(';')[0];
  assert.deepEqual(await(await request('/workspace',device2)).json(),saved);
  const r=await request('/account/register','',{email:'person-b@example.test',password});
  const otherSession=r.headers.getSetCookie()[0].split(';')[0];
  assert.notEqual((await(await request('/workspace',otherSession)).json()).families[0].name,'Account A demo');
  assert.equal((await request('/assessment?revision=1',otherSession)).status,404);
  await request('/account/logout',session,{});
  assert.equal(await identity(db,{headers:{cookie:session}}),null);
  assert.equal((await(await request('/account',device2)).json()).email,mail);
  assert.equal((await request('/account/register','',{email:'weak@example.test',password:'small'})).status,422);
  assert.equal((await request('/account/verify','',{code:'00000000'})).status,404);
  const stored=(await db.query('SELECT password_hash FROM kinfield_accounts WHERE email=$1',[mail])).rows[0].password_hash;
  assert.ok(stored.startsWith('scrypt-v1:'));assert.ok(!stored.includes(password));
 }finally{if(server&&server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}await db.end()}
});
