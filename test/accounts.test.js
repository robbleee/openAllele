const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {Pool}=require('pg');
const {identity,hash}=require('../lib/accounts');
const {assess}=require('../lib/assessment');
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
  assert.equal(first.status,401);
  // A browser that used the tool before sign-in became mandatory can still import its own tree.
  const legacyToken=crypto.randomBytes(32).toString('hex'),guest='kinfield_session='+legacyToken;
  const legacyKey=hash(legacyToken),scope=hash('scope:'+legacyKey);
  const families=(await db.query("SELECT families FROM kinfield_seed WHERE dataset='fictional-v1'")).rows[0].families;
  families[0].name='Account A demo';
  const workspace={families,scope,version:1};
  await db.query('INSERT INTO kinfield_workspaces(session_hash,version,families) VALUES($1,1,$2)',[legacyKey,JSON.stringify(families)]);
  await db.query('INSERT INTO kinfield_assessment_revisions(session_hash,version,inputs,assessment) VALUES($1,1,$2,$3)',[legacyKey,JSON.stringify(families),JSON.stringify(assess(families,1))]);
  assert.equal((await request('/workspace',guest)).status,401);
  assert.equal((await request('/workspace',guest,workspace,'PUT')).status,401);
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
  assert.equal((await example('',saved.scope)).status,401);
  assert.equal((await example(session,workspace.scope)).status,403);
  assert.equal((await example(session,saved.scope)).status,401);
  const calculate=(cookie,scope,confirm)=>fetch(api+'/canrisk-calculate',{method:'POST',headers:{cookie,'Content-Type':'text/plain','X-Kinfield-Scope':scope,'X-Kinfield-Confirm':confirm,Authorization:'Token '+'x'.repeat(24)},body:'unreviewed text'});
  assert.equal((await calculate(session,saved.scope,'')).status,403);
  assert.equal((await calculate('',saved.scope,'send-reviewed-pedigree')).status,401);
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
  const ai=loginCookie=>request('/account/ai-request',loginCookie,{});
  const attempts=await Promise.all(Array.from({length:13},(_,i)=>ai(i%2?session:device2)));
  assert.equal(attempts.filter(r=>r.status===200).length,12);
  assert.equal(attempts.find(r=>r.status===429).headers.get('retry-after'),'600');
  assert.equal((await ai(otherSession)).status,200);
  assert.equal((await ai('')).status,401);
  assert.equal((await request('/workspace',session)).status,200);
  await request('/account/logout',session,{});
  assert.equal(await identity(db,{headers:{cookie:session}}),null);
  assert.equal((await request('/workspace',session)).status,401);
  assert.equal((await(await request('/account',device2)).json()).email,mail);
  assert.equal((await request('/account/register','',{email:'weak@example.test',password:'small'})).status,422);
  assert.equal((await request('/account/verify','',{code:'00000000'})).status,404);
  const stored=(await db.query('SELECT password_hash FROM kinfield_accounts WHERE email=$1',[mail])).rows[0].password_hash;
  assert.ok(stored.startsWith('scrypt-v1:'));assert.ok(!stored.includes(password));
 }finally{if(server&&server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}await db.end()}
});
