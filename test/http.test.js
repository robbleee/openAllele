const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {Pool}=require('pg');
const {migrate}=require('../db/connect');

test('PostgreSQL workspace, assessment revision, replay, conflict and session isolation',{
 skip:!process.env.KINFIELD_TEST_DATABASE_URL, timeout:30000
},async()=>{
 const connectionString=process.env.KINFIELD_TEST_DATABASE_URL;
 const db=new Pool({connectionString});let server;
 try{
  await migrate(db);
  const port=process.env.KINFIELD_TEST_PORT||'54972';
  server=spawn(process.execPath,[require.resolve('../server')],{env:{...process.env,PORT:port,DATABASE_URL:connectionString},stdio:'ignore'});
  const base='http://127.0.0.1:'+port+'/api';
  let response;
  for(let i=0;i<60;i++){
   try{response=await fetch(base+'/workspace');break}catch{await new Promise(resolve=>setTimeout(resolve,50))}
  }
  assert.equal(response.status,200);
  const cookie=response.headers.get('set-cookie').split(';')[0];
  const initial=await response.json();
  const get=path=>fetch(base+path,{headers:{cookie}});
  const put=body=>fetch(base+'/workspace',{method:'PUT',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)});
  const {families}=initial;
  const invalid=structuredClone(initial);invalid.families[0].people[0].parents=[invalid.families[0].index];
  assert.equal((await put(invalid)).status,422);assert.equal((await (await get('/workspace')).json()).version,0);
  families[0].name='Edited fictional family';
  assert.equal((await put(initial)).status,200);assert.equal((await put(initial)).status,200);
  const old=await(await get('/assessment?revision=1')).json();
  assert.equal(old.families[0].name,families[0].name);
  const indexReferrals=old.families[0].people.find(q=>q.id==='s').referrals;
  assert.ok(indexReferrals.some(r=>r.guideline.includes('NG241')&&r.evidence.some(e=>e.personId==='g')));
  assert.ok(indexReferrals.some(r=>r.guideline.includes('CG164')&&r.evidence.some(e=>e.reference==='DEMO-P17')));
  assert.match(old.inputHash,/^[a-f0-9]{64}$/);assert.ok(old.recordedAt);
  families[0].name='Second edit';assert.equal((await put(initial)).status,409);
  assert.equal((await put({families,version:1})).status,200);
  const newest=await(await get('/assessment')).json();assert.equal(newest.revision,2);assert.notEqual(newest.inputHash,old.inputHash);
  assert.deepEqual(await(await get('/assessment?revision=1')).json(),old);
  assert.equal((await fetch(base+'/assessment?revision=1')).status,404);
  families[0].notes=[{id:'n1',body:'Confirm the family history',updated:new Date().toISOString()}];
  families[0].people[0].notes=[{id:'p1',body:'Question for next visit',updated:new Date().toISOString()}];
  const one=[families[0]];
  assert.equal((await put({families:one,version:2})).status,200);
  assert.deepEqual((await(await get('/workspace')).json()).families,one);
  assert.equal((await put({families:[],version:3})).status,200);
  assert.deepEqual((await(await get('/workspace')).json()).families,[]);
  assert.deepEqual((await(await get('/assessment')).json()).families,[]);
 }finally{
  if(server&&server.exitCode===null){const done=once(server,'exit');server.kill();await done}
  await db.end();
 }
});
