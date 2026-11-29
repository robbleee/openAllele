const test=require('node:test');
const assert=require('node:assert/strict');
const {examples}=require('../public/model');
const {demoCalculationInputs}=require('../public/demo-canrisk');

test('fictional calculation inputs preserve the original record and identify only the seed lab reports',()=>{
 for(const input of examples()){
  const original=structuredClone(input);
  const {family,geneTests,disclosures}=demoCalculationInputs(input);
  assert.deepEqual(input,original);
  assert.ok(disclosures.length);
  for(const p of family.people){
   if(p.demoModelParent){assert.equal(p.age,null);assert.equal(p.historyStatus,'unknown');continue}
   assert.match(p.canriskEdits.Yob,/^\d{4}$/);
   assert.ok(p.parents.length===0||p.parents.length===2);
   if(p.labRef)assert.ok(geneTests.has(p.id));
  }
  if(family.demoId==='wynne'){
   assert.deepEqual(geneTests.get('idris'),{gene:'BRCA2',code:'T:N'});
   const roots=['tomas','delyth','idris'].map(id=>family.people.find(p=>p.id===id).parents);
   assert.deepEqual(roots[0],roots[1]);assert.deepEqual(roots[0],roots[2]);
  }
 }
});

test('edited clinical inputs, new members and imported pedigrees receive no stale demo defaults',()=>{
 const f=examples()[0],relative=f.people.find(p=>p.id==='m'),target=f.people.find(p=>p.id===f.index);
 relative.labRef='new report';
 target.canriskEdits={Yob:'0'};
 f.people.find(p=>p.id==='g').age=79;
 const peter=f.people.find(p=>p.id==='h');peter.historyStatus='unknown';
 f.people.push({...structuredClone(peter),id:'other',historyStatus:undefined});
 const {family,geneTests,unaffected}=demoCalculationInputs(f);
 assert.equal(family.people.find(p=>p.id===f.index).canriskEdits.Yob,'0');
 assert.equal(family.people.find(p=>p.id==='g').canriskEdits,undefined);
 assert.ok(!geneTests.has(relative.id));assert.ok(!unaffected.includes(peter.id));assert.ok(!unaffected.includes('other'));
 assert.equal(family.people.find(p=>p.id==='other').canriskEdits,undefined);
 f.canrisk={original:'imported'};
 assert.deepEqual(demoCalculationInputs(f).family,f);
 delete f.canrisk;f.name='Another family';
 assert.deepEqual(demoCalculationInputs(f).family,f);
});
