'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {Pool}=require('pg');
const {migrate}=require('../db/connect');
const {mailTransport,sendConfirmation,issueConfirmation,confirmEmail}=require('../lib/confirmation');

test('Mailgun confirmation uses the configured sender and sends only the address and code',async()=>{
 const transport=mailTransport({KINFIELD_MAIL_FROM:'account@mail.example.com',KINFIELD_MAILGUN_DOMAIN:'mail.example.com',MAILGUN_API_KEY:'test-key'});
 let sent;
 await sendConfirmation('recipient@example.test','00123456',transport,async(url,options)=>{
  sent=Object.fromEntries(options.body);
  assert.equal(url,'https://api.mailgun.net/v3/mail.example.com/messages');
  assert.equal(options.redirect,'error');
  return {ok:true};
 });
 assert.equal(sent.to,'recipient@example.test');
 assert.equal(sent.from,'openAllele <account@mail.example.com>');
 assert.equal(sent['o:tracking'],'no');
 assert.match(sent.text,/00123456/);
 await assert.rejects(sendConfirmation('recipient@example.test','00123456',transport,async()=>({ok:false})),/delivery unavailable/);
 assert.equal(mailTransport({}),null);
});

test('confirmation codes bind the address and browser, expire, limit guesses and are consumed once',{
 skip:!process.env.KINFIELD_TEST_DATABASE_URL
},async()=>{
 const db=new Pool({connectionString:process.env.KINFIELD_TEST_DATABASE_URL});
 const email=randomUUID()+'@example.test';
 try{
  await migrate(db);
  await db.query('INSERT INTO kinfield_accounts(email,workspace_key) VALUES($1,$2)',[email,randomUUID()]);
  let code;
  const issue=()=>issueConfirmation(db,email,async(recipient,issued)=>{assert.equal(recipient,email);code=issued});
  const failed=await issueConfirmation(db,email,async()=>{throw Error('unavailable')});
  assert.equal(failed.status,503);
  assert.equal((await db.query('SELECT 1 FROM kinfield_challenges WHERE email=$1',[email])).rowCount,0);
  const first=await issue();
  assert.equal(await confirmEmail(db,email,first.secret,'bad'),false);
  assert.equal(await confirmEmail(db,'other@example.test',first.secret,code),false);
  assert.equal(await confirmEmail(db,email,'a'.repeat(64),code),false);
  const wrong=code==='00000000'?'00000001':'00000000';
  for(let i=0;i<5;i++)assert.equal(await confirmEmail(db,email,first.secret,wrong),false);
  assert.equal(await confirmEmail(db,email,first.secret,code),false);
  const expired=await issue();
  await db.query("UPDATE kinfield_challenges SET expires_at=now()-interval '1 second' WHERE email=$1",[email]);
  assert.equal(await confirmEmail(db,email,expired.secret,code),false);
  const valid=await issue();
  assert.deepEqual((await Promise.all([confirmEmail(db,email,valid.secret,code),confirmEmail(db,email,valid.secret,code)])).sort(),[false,true]);
  assert.ok((await db.query('SELECT email_confirmed_at FROM kinfield_accounts WHERE email=$1',[email])).rows[0].email_confirmed_at);
 }finally{
  await db.query('DELETE FROM kinfield_challenges WHERE email=$1',[email]);
  await db.query('DELETE FROM kinfield_accounts WHERE email=$1',[email]);
  await db.end();
 }
});
