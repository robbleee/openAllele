const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {calculatePedigree}=require('../lib/hosted-canrisk');
const {calculateExample}=require('../scripts/check-canrisk-api');
const {readCanRiskFile}=require('../public/canrisk-file');

test('prostate example sends the published male-target fixture to Cambridge’s prostate endpoint',async t=>{
 const file=fs.readFileSync(require.resolve('../scripts/fixtures/canrisk-prostate-example.txt'),'utf8');
 const [f]=readCanRiskFile(file);
 assert.equal(f.people.find(p=>p.id===f.index).sex,'M');
 let includeRisk=true;
 const expected=Object.entries({'no mutation':0.9,BRCA1:0.05,BRCA2:0.025,HOXB13_hom:0.001,HOXB13_het:0.024})
  .map(([key,decimal])=>({[key]:{decimal,percent:100*decimal}}));
 t.mock.method(global,'fetch',async(url,options)=>{
  assert.equal(url,'https://canrisk.org/prostate/');
  assert.equal(options.headers.Authorization,'Token test');
  assert.equal(await options.body.get('pedigree_data').text(),file);
  const subject={family_id:f.code,proband_id:f.index,mutation_probabilities:expected};
  if(includeRisk)subject.cancer_risks=[{age:55,'prostate cancer risk':{decimal:.02,percent:2}}];
  return Response.json({timestamp:'2026-01-01T00:00:00Z',version:'test',pedigree_result:[subject]});
 });
 const report=await calculateExample('test','prostate');
 assert.equal(report.outcome.disease,'prostate cancer risk');
 assert.deepEqual(report.pedigree_result[0].mutation_probabilties,expected);
 includeRisk=false;
 assert.equal((await calculatePedigree('test','prostate',file)).outcome,null);
 expected.pop();
 await assert.rejects(calculatePedigree('test','prostate',file),/Inconsistent HOXB13/);
});

test('an ineligible prostate target is rejected before any network request',async t=>{
 const spy=t.mock.method(global,'fetch',()=>{throw Error('unexpected request')});
 const file=fs.readFileSync(require.resolve('../scripts/fixtures/canrisk-example.txt'),'utf8');
 await assert.rejects(calculatePedigree('test','prostate',file),{status:422});
 assert.equal(spy.mock.callCount(),0);
});
