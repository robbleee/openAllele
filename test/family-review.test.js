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
 assert.match(detail.question,/before age 40/);
 assert.deepEqual(detail.bands.map(b=>[b.min,b.max,b.changes.length]),[[0,39,1],[40,65,0]]);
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
 assert.deepEqual(row.details[0].changes,[]);
 assert.deepEqual(row.details[0].retained.map(c=>c.personId),['adult','child']);
 assert.ok(row.details[0].retained.every(c=>c.recommendations.every(r=>r.reason.includes('Clinical record'))));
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
test('age intervals agree at every age with direct evaluation, including simultaneous cutoffs',()=>{
 const f=family(),p=f.people[0];p.living=true;p.diagnoses[0].tripleNegative=true;
 const detail=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id).details.find(d=>d.kind==='ageRanges');
 assert.deepEqual(detail.bands.map(b=>[b.min,b.max]),[[0,39],[40,59],[60,65]]);
 const {routes,familyHistoryReferrals}=require('../public/model');
 for(let age=0;age<=65;age++){
  p.diagnoses[0].age=age;
  const {changes}=detail.bands.find(b=>b.min<=age&&age<=b.max);
  for(const q of f.people){
   const expected=[...routes(f,q).filter(r=>r.diagnosticCandidate).map(r=>r.code),
    ...familyHistoryReferrals(f,q).filter(r=>r.action.startsWith('Review referral')).map(r=>r.guideline+' · '+r.action)].sort();
   assert.deepEqual(changes.find(c=>c.personId===q.id)?.added??[],expected);
  }
 }
});
test('joint prompt only includes recommendations that require both answers',()=>{
 const f=family(),p=f.people[1];p.age=null;delete p.historyStatus;
 f.people[0].diagnoses=[dx('Breast',36,'Pathology report'),dx('Ovarian',40,'Clinical record')];
 const row=familyTestingPlan(f).reviewQueue.find(r=>r.id===p.id);
 const joint=row.details.find(d=>d.kind==='joint');
 assert.equal(joint.changes[0].added.length,1);
 assert.match(joint.changes[0].added[0],/CG164/);
 assert.ok(row.details.some(d=>d!==joint&&d.changes.some(c=>c.added.some(a=>a.includes('NG241')))));
 p.age=18;
 assert.ok(!familyTestingPlan(f).reviewQueue.flatMap(r=>r.details).some(d=>d.kind==='joint'));
});
test('rule-out comparison distinguishes lost and independently supported referrals in the same family',()=>{
 const f=family();f.people[0].diagnoses=[dx('Ovarian',40)];
 f.people[2].diagnoses=[dx('Ovarian',44,'Pathology report')];delete f.people[2].historyStatus;
 const before=structuredClone(f);
 const report=assess([f],0).families[0].testingPlan.reviewQueue.find(r=>r.id==='parent').details.find(d=>d.kind==='ruleOut');
 assert.deepEqual(report.changes.map(c=>c.personId),['adult']);
 const child=report.retained.find(c=>c.personId==='child');
 assert.match(child.recommendations[0].reason,/partner.*Pathology report/);
 assert.deepEqual(f,before);
});
test('missing facts across two people can change a referral together',()=>{
 const f=family();delete f.people[1].historyStatus;
 const details=familyTestingPlan(f).reviewQueue.find(r=>r.id==='parent').details;
 assert.equal(details.length,1);
 assert.equal(details[0].kind,'joint');
 assert.equal(details[0].changes[0].personId,'adult');
 assert.match(details[0].changes[0].added[0],/CG164/);
});
