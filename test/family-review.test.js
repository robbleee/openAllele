'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {examples}=require('../public/model');
const {familyTestingPlan}=require('../public/testing-plan');
const {assess}=require('../lib/assessment');
const person=(id,parents=[])=>({id,name:id,sex:'F',living:true,age:65,historyStatus:'unaffected',parents,diagnoses:[],variant:''});
const dx=(site,age,source='Family reported')=>({site,age,source,ref:source==='Family reported'?'':'example'});
function family(){
 const parent=person('parent');delete parent.historyStatus;
 parent.living=false;parent.diagnoses=[dx('Breast',null,'Clinical record')];
 return {name:'Example',index:'adult',people:[parent,person('adult',['parent']),person('partner'),person('child',['adult','partner'])]};
}
test('a missing age in a deceased parent can change the adult child’s referral',()=>{
 const f=family(),before=structuredClone(f),queue=assess([f],1).families[0].testingPlan.reviewQueue;
 assert.deepEqual(f,before);
 assert.equal(queue[0].id,'parent');
 assert.equal(queue[0].priority,'Decision-changing detail');
 const [detail]=queue[0].details;
 assert.match(detail.assumption,/39/);
 assert.deepEqual(detail.changes.map(c=>c.personId),['adult']);
 assert.match(detail.changes[0].added[0],/CG164/);
 f.people[0].diagnoses[0].age=39;
 assert.equal(familyTestingPlan(f).reviewQueue[0].id,'adult');
 f.people[0].diagnoses[0].age=40;
 assert.deepEqual(familyTestingPlan(f).reviewQueue,[]);
});
test('removing reported evidence must change the action even with another matching record',()=>{
 const f=family(),p=f.people[0];p.diagnoses=[dx('Ovarian',45)];
 let row=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id);
 assert.deepEqual(row.details[0].changes.map(c=>c.personId),['adult','child']);
 assert.ok(row.details[0].changes.every(c=>c.removed.some(a=>a.includes('NG241'))));
 p.diagnoses.push(dx('Ovarian',45,'Clinical record'));
 row=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id);
 assert.deepEqual(row.details,[]);
 assert.equal(row.priority,'Missing information');
});
test('first family review reflects downstream reach and changes after a confirmed result',()=>{
 const f=examples().at(-1);
 assert.equal(familyTestingPlan(f).reviewQueue[0].id,'tomas');
 Object.assign(f.people.find(p=>p.id==='tomas'),{variant:'Targeted negative',labRef:'example',familialKey:'DEMO-W52-BRCA2',variantClass:'negative'});
 assert.notEqual(familyTestingPlan(f).reviewQueue[0].id,'tomas');
});
test('reviewed classification is conditional on a referenced report',()=>{
 const f=family(),p=f.people[0];p.diagnoses=[];
 Object.assign(p,{variant:'Example finding',variantClass:'unreviewed',labRef:'example'});
 let row=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id);
 assert.ok(row.details.some(d=>d.changes.some(c=>c.personId==='adult'&&c.added.some(x=>x.startsWith('R242')))));
 assert.equal(p.variantClass,'unreviewed');
 p.labRef='';
 row=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id);
 assert.deepEqual(row.details,[]);
});
