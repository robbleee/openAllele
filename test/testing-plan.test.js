const test=require('node:test');
const assert=require('node:assert/strict');
const {examples}=require('../public/model');
const {familyTestingPlan}=require('../public/testing-plan');
test('Wynne prioritises the intervening adult, retaining an independent eligible branch',()=>{
 const f=examples().at(-1),plan=familyTestingPlan(f);
 assert.deepEqual(plan.cascade.map(r=>r.id),['tomas','osian']);
 assert.deepEqual(plan.cascade[0].downstream,['rhiannon','mari']);
 assert.equal(plan.cascade[0].reference,'DEMO-W01');
 assert.deepEqual(plan.diagnostic,[]);
 Object.assign(f.people.find(p=>p.id==='tomas'),{variant:'Targeted negative',labRef:'demo',familialKey:'DEMO-W52-BRCA2',variantClass:'negative'});
 assert.deepEqual(familyTestingPlan(f).cascade.map(r=>r.id),['osian']);
});
test('affected diagnostic review and tumour work-up remain distinct',()=>{
 const f=examples()[1];
 assert.deepEqual(familyTestingPlan(f).diagnostic.map(r=>[r.id,r.test]),[['e','R211 · Inherited polyposis and early onset colorectal cancer germline testing']]);
 f.people.find(p=>p.id==='e').diagnoses[0].age=61;assert.deepEqual(familyTestingPlan(f).diagnostic,[]);
});
