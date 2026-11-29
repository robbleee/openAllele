'use strict';
function familyTestingPlan(f){
 const model=typeof module==='undefined'?{routes,pedigreeContext,actionableVariant}:require('./model');
 const transmission=typeof module==='undefined'?familialTransmission:require('./carrier').familialTransmission;
 const context=model.pedigreeContext(f);
 const branch=new Map(f.people.map(p=>[p.id,transmission(f,p)]));
 const cascade=[],diagnostic=[];
 const titles={R208:'Inherited breast and ovarian cancer testing',R211:'Inherited polyposis and early onset colorectal cancer germline testing',R367:'Inherited pancreatic cancer testing',R430:'Inherited prostate cancer testing'};
 for(const p of f.people){
  if(!p.living||p.age===null||p.age<18||p.variant)continue;
  const indications=model.routes(f,p,context);
  if(p.diagnoses.length){
   const hits=indications.filter(r=>r.diagnosticCandidate);
   if(hits.length){
    const codes=[...new Set(hits.map(r=>r.code.split(' ')[0]))];
    diagnostic.push({id:p.id,test:codes.map(code=>code+' · '+titles[code]).join(' / '),
     why:hits.map(r=>r.reason).join(' '),next:'Confirm the primary diagnosis, supporting records and prior testing with the genomic laboratory. Agree the indication and panel before requesting a sample.',
     follow:'If a pathogenic familial variant is found, review relatives for targeted testing. If the result is uninformative, reassess the family history and residual risk.'});
   }
   continue;
  }
  if(!indications.some(r=>r.code.startsWith('R242')))continue;
  for(const r of branch.get(p.id).filter(x=>x.status==='prior'&&x.path.length===2)){
   const source=f.people.find(q=>q.id===r.path[0]);
   const downstream=f.people.filter(q=>q.living && branch.get(q.id).some(t=>t.status==='prior'&&t.path[0]===source.id&&t.path.slice(1,-1).includes(p.id)));
   cascade.push({id:p.id,test:'R242 · targeted familial variant test',finding:source.variant,reference:source.labRef,
    why:'Parent '+source.name+' has a documented finding. '+(downstream.length?'A result for '+p.name+' would also clarify inheritance for '+downstream.map(q=>q.name).join(', ')+'.':'This result would clarify '+p.name+'’s own carrier status.'),
    downstream:downstream.map(q=>q.id),next:'Check the original laboratory report ('+source.labRef+'), exact familial variant, consent and whether testing has already been done.',
    follow:'If positive, discuss gene-specific care and testing for eligible relatives. A targeted negative resolves transmission of this variant through this person. Assess other cancer history separately.'});
  }
 }
 cascade.sort((a,b)=>b.downstream.length-a.downstream.length);
 const plan={cascade,diagnostic};
 const buildQueue=typeof module==='undefined'?familyReviewQueue:require('./family-review').familyReviewQueue;
 return {...plan,reviewQueue:buildQueue(f,plan)};
}
if(typeof module!=='undefined')module.exports={familyTestingPlan};
