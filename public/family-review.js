'use strict';

// Compare actions, so another piece of evidence for an existing indication does not count twice.
function familyReviewQueue(f,plan){
 const model=typeof module==='undefined'?{routes,pedigreeContext,familyHistoryReferrals,cancerSite,actionableVariant,fraternalTwinOf,closeBloodRelative}:require('./model');
 const context=model.pedigreeContext(f);
 function actions(tree,p,ruleContext=context){
  if(!p.living)return [];
  const indications=model.routes(tree,p,ruleContext).filter(r=>r.diagnosticCandidate||r.code.startsWith('R242')||r.code==='Reconcile laboratory reports');
  const referrals=model.familyHistoryReferrals(tree,p).filter(r=>r.action.startsWith('Review referral'));
  return [...new Set([...indications.map(r=>r.code),...referrals.map(r=>r.guideline+' · '+r.action)])].sort();
 }
 const current=new Map(f.people.map(p=>[p.id,actions(f,p)]));
 const queue=[];
 for(const p of f.people){
  const gaps=[],details=[];
  const ownActions=current.get(p.id);
  const twin=model.fraternalTwinOf(f,p);
  const subjects=f.people.filter(q=>q.living&&(q.id===p.id||q.id===twin?.id||model.closeBloodRelative(f,p,q)));
  function tryDetail(question,assumption,patch,targets){
   const replacement={...p,...patch};
   const tree={...f,people:f.people.map(q=>q.id===p.id?replacement:q)};
   const ruleContext=patch.variantClass?model.pedigreeContext(tree):context;
   const changes=[];
   for(const q of targets){
    const before=current.get(q.id),after=actions(tree,q.id===p.id?replacement:q,ruleContext);
    const added=after.filter(x=>!before.includes(x)),removed=before.filter(x=>!after.includes(x));
    if(added.length||removed.length)changes.push({personId:q.id,name:q.name,added,removed});
   }
   if(changes.length)details.push({question,assumption,changes});
  }
  if(p.living&&p.age===null){
   gaps.push('Current age');
   const adultAge=Math.max(18,...p.diagnoses.map(d=>d.age??0));
   tryDetail('What is the current age?','If age '+adultAge+' is confirmed',{age:adultAge},[p]);
  }
  if(!p.diagnoses.length&&p.historyStatus!=='unaffected'){
   gaps.push('Personal cancer history');
   if(p.living)tryDetail('Has the personal cancer history been reviewed?','If no personal cancer history is confirmed',{historyStatus:'unaffected'},[p]);
  }
  if(p.variant&&!model.actionableVariant(p)&&(!p.labRef||!p.variantClass||p.variantClass==='unreviewed'))gaps.push('Germline classification and original laboratory report');
  if(p.variant&&p.labRef?.trim()&&(!p.variantClass||p.variantClass==='unreviewed')){
   tryDetail('How does the original laboratory report classify the finding?','If the referenced report confirms a pathogenic classification',
    {variantClass:'pathogenic'},f.people.filter(q=>q.living&&context.related(p,q)));
  }
  p.diagnoses.forEach((d,i)=>{
   const label=d.site+(d.age===null?'':' at age '+d.age);
   if(d.age===null){
    gaps.push('Age at diagnosis of '+d.site);
    const site=model.cancerSite(d.site);
    const example={breast:39,colorectal:39,endometrial:39,'small bowel':39,prostate:49,pancreatic:59,melanoma:59}[site];
    if(Number.isInteger(example)){
     const age=Math.min(example,p.age??example);
     tryDetail('At what age was '+d.site+' diagnosed?','If the diagnosis occurred at age '+age,
      {diagnoses:p.diagnoses.map((x,j)=>j===i?{...x,age}:x)},subjects);
    }
   }
   if(d.source==='Family reported'){
    gaps.push('Confirmation of reported '+label);
    tryDetail('Does the record confirm '+label+' as a primary diagnosis?','If this reported diagnosis is ruled out',
     {diagnoses:p.diagnoses.filter((_,j)=>j!==i)},subjects);
   }
  });
  const downstream=new Set(plan.cascade.filter(r=>r.id===p.id).flatMap(r=>r.downstream));
  const affected=new Set(details.flatMap(d=>d.changes.map(c=>c.personId)));
  if(!ownActions.length&&!gaps.length&&!details.length)continue;
  const priority=ownActions.length?'Current recommendation':details.length?'Decision-changing detail':'Missing information';
  details.sort((a,b)=>b.changes.length-a.changes.length||a.question.localeCompare(b.question));
  queue.push({id:p.id,name:p.name,priority,actions:ownActions,gaps:[...new Set(gaps)],details,
   downstreamCount:downstream.size,affectedCount:affected.size});
 }
 const tier={'Current recommendation':0,'Decision-changing detail':1,'Missing information':2};
 return queue.sort((a,b)=>tier[a.priority]-tier[b.priority]||b.downstreamCount-a.downstreamCount||
  b.affectedCount-a.affectedCount||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
if(typeof module!=='undefined')module.exports={familyReviewQueue};
