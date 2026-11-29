'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {familyHistoryReferrals}=require('../public/model');
const {assess}=require('../lib/assessment');

const person=(id,sex,parents=[])=>({id,name:id,sex,parents,living:true,age:70,diagnoses:[],variant:''});
const diagnosis=(site,age)=>({site,age,source:'Pathology report',ref:'P-123'});
function pedigree(){
 const target=person('index','M',['father','mother']);target.historyStatus='unaffected';
 const people=[target,person('father','M',['gf','gm']),person('mother','F'),
  person('gf','M'),person('gm','F'),person('aunt','F',['gm','gf']),
  person('cousin','F',['aunt']),person('partner','F'),person('child','U',['index','partner'])];
 return {name:'Fictional family',index:target.id,people};
}
test('ovarian family history through an unaffected father reaches the assessment with its provenance',()=>{
 const f=pedigree(),p=f.people[0],aunt=f.people.find(q=>q.id==='aunt');
 f.people[1].historyStatus='unaffected';
 aunt.living=false;
 aunt.diagnoses=[{site:'Ovary',age:null,source:'Family reported',ref:''}];
 for(const q of f.people.filter(q=>['partner','cousin'].includes(q.id)))q.diagnoses=[diagnosis('Ovarian',50)];
 const result=assess([f],1).families[0].people.find(q=>q.id===p.id);
 assert.deepEqual(result.referrals,familyHistoryReferrals(f,p));
 assert.equal(result.referrals.length,1);
 assert.match(result.referrals[0].guideline,/NG241/);
 assert.deepEqual(result.referrals[0].evidence,[{personId:'aunt',name:'aunt',site:'Ovary',age:null,source:'Family reported',reference:''}]);
 assert.deepEqual(result.testing.filter(r=>r.diagnosticCandidate),[]);
 aunt.diagnoses[0].site='possible ovarian';
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
});
test('breast referral checks relationship, age boundary, sex and personal history',()=>{
 const f=pedigree(),[p,father,mother]=f.people;
 mother.diagnoses=[diagnosis('Breast cancer',40)];
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
 mother.diagnoses[0].age=39;
 assert.match(familyHistoryReferrals(f,p)[0].action,/secondary-care/);
 mother.diagnoses[0].age=null;
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
 father.diagnoses=[diagnosis('Breast',null)];
 delete p.historyStatus;
 assert.match(familyHistoryReferrals(f,p)[0].action,/Clarify/);
 p.diagnoses=[diagnosis('Breast',55)];
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
 p.diagnoses=[];p.age=17;
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
 p.age=70;p.living=false;
 assert.deepEqual(familyHistoryReferrals(f,p),[]);
});
