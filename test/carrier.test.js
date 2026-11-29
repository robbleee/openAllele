const test=require('node:test');
const assert=require('node:assert/strict');
const {examples}=require('../public/model');
const {familialTransmission,parseCarrierReport,carrierSummary}=require('../public/carrier');
const {validateFamilies}=require('../lib/validate');
const family=()=>examples()[2];
const member=(f,id)=>f.people.find(p=>p.id===id);
const forPerson=(f,id)=>familialTransmission(f,member(f,id));
test('known-variant priors follow biological lines only',()=>{
 const f=family();
 assert.equal(forPerson(f,'elin')[0].status,'documented');
 assert.equal(forPerson(f,'carys')[0].percent,50);
 assert.deepEqual(forPerson(f,'ffion')[0].path,['elin','carys','ffion']);
 assert.equal(forPerson(f,'ffion')[0].percent,25);
 assert.deepEqual(forPerson(f,'owain'),[]);
 member(f,'ffion').parents=['carys','lowri'];
 assert.equal(forPerson(f,'ffion')[0].status,'complex');
 member(f,'elin').variantClass='uncertain';
 assert.deepEqual(forPerson(f,'ffion'),[]);
});
test('a negative only blocks the matching familial variant',()=>{
 const f=family();member(f,'elin').familialKey='G41';
 Object.assign(member(f,'carys'),{variant:'targeted negative',variantClass:'negative',labRef:'demo',familialKey:'other'});
 assert.equal(forPerson(f,'ffion')[0].percent,25);
 member(f,'carys').familialKey='G41';
 assert.equal(forPerson(f,'ffion')[0].status,'blocked');
 assert.equal(forPerson(f,'carys')[0].status,'negative');
});
const report=()=>({version:'test fixture',timestamp:'2026-01-01T00:00:00Z',warnings:['Synthetic'],pedigree_result:[{family_id:'FM041',proband_id:'carys',mutation_probabilties:[{'no mutation':{decimal:.975,percent:97.5}},{BRCA1:{decimal:.025,percent:2.5}}]}]});
test('model results match both IDs and retain original precision and warnings',()=>{
 const f=family(),p=member(f,'carys');
 const parsed=parseCarrierReport(report(),f,p),s=carrierSummary(parsed);
 assert.ok(Math.abs(s.anyPercent-2.5)<1e-8);assert.equal(s.genes[0].percent,2.5);assert.deepEqual(s.warnings,['Synthetic']);
 for(const mutate of [r=>r.family_id='other',r=>r.proband_id='other',r=>r.mutation_probabilties.pop(),r=>r.mutation_probabilties[1].BRCA1.percent=4,r=>r.mutation_probabilties.push(r.mutation_probabilties[1])]){
  const bad=report();mutate(bad.pedigree_result[0]);p.carrierReport=bad;assert.ok(validateFamilies([f]));
 }
});
test('local model adapter sends reviewed file and rejects incorrect target before calling engine',async()=>{
 const http=require('node:http');
 const {calculateCarrier}=require('../lib/carrier-engine');
 const {Readable}=require('node:stream');
 let count=0;
 const server=http.createServer(async(req,res)=>{count++;assert.equal(req.headers.authorization,'Token fixture');let body='';for await(const c of req)body+=c;assert.match(body,/pedigree_data/);res.end(JSON.stringify(report()))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 process.env.KINFIELD_BWS_URL='http://127.0.0.1:'+server.address().port+'/boadicea/';
 process.env.KINFIELD_BWS_TOKEN='fixture';
 try{
  async function run(person){
   const req=Readable.from([Buffer.from(JSON.stringify({family:'FM041',person,file:'##CanRisk 4\nFM041 ANON 1 carys 0 0 F'}))]);req.method='POST';req.headers={'content-type':'application/json'};
   return calculateCarrier(req,{},(_,code,response)=>({code,response}));
  }
  assert.equal((await run('wrong')).code,422);assert.equal(count,0);
  assert.deepEqual((await run('carys')).response,report());assert.equal(count,1);
 }finally{delete process.env.KINFIELD_BWS_TOKEN;delete process.env.KINFIELD_BWS_URL;server.closeAllConnections();server.close()}
});
test('Wynne pedigree illustrates four generations and three distinct test histories',()=>{
 const f=examples().find(f=>f.demoId==='wynne');
 assert.deepEqual(f,require('../db/seed.json').find(f=>f.demoId==='wynne'));
 assert.equal(validateFamilies([f]),null);
 for(const [id,expected] of Object.entries({agnes:'documented',tomas:50,rhiannon:25,mari:12.5,delyth:'documented',osian:50,idris:'negative',cerys:'blocked'})){
  const results=forPerson(f,id);assert.equal(results.length,1);assert.equal(results[0].percent??results[0].status,expected);
 }
});
test('age-specific reports select the intended target, preserve baseline and reject inconsistent risks',()=>{
 const {parseRiskReport}=require('../public/carrier');
 const f=family(),p=member(f,'carys'),raw=report(),key='breast cancer risk';
 const row=percent=>({age:65,[key]:{decimal:percent/100,percent}});
 Object.assign(raw.pedigree_result[0],{cancer_risks:[row(2.3)],baseline_cancer_risks:[row(1.1)]});
 const outcome=parseRiskReport(raw,f,p);
 assert.equal(outcome.disease,key);
 p.canriskOutcomes={[key]:outcome.report};assert.equal(validateFamilies([f]),null);
 assert.deepEqual(outcome.report.pedigree_result[0].baseline_cancer_risks,[row(1.1)]);
 raw.pedigree_result[0].cancer_risks[0][key].decimal=0.99;assert.throws(()=>parseRiskReport(raw,f,p));
});

test('assessments retain separate model carrier probabilities and older reports with unspecified model',()=>{
 const f=family(),p=member(f,'carys');
 const ovarian=report();
 ovarian.pedigree_result[0].mutation_probabilties[1]={BRIP1:{decimal:.025,percent:2.5}};
 p.canriskCarriers={breast:report(),ovarian};p.carrierReport=report();
 const person=require('../lib/assessment').assess([f],2).families[0].people.find(x=>x.id===p.id);
 assert.equal(person.carrier.models.breast.genes[0].gene,'BRCA1');
 assert.equal(person.carrier.models.ovarian.genes[0].gene,'BRIP1');
 assert.equal(person.carrier.model.genes[0].gene,'BRCA1');
 ovarian.pedigree_result[0].proband_id='other';
 assert.ok(validateFamilies([f]));
 p.canriskCarriers={unknown:report()};
 assert.ok(validateFamilies([f]));
});
