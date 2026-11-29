'use strict';

// Compare actions, so another piece of evidence for an existing indication does not count twice.
function familyReviewQueue(f,plan){
 const model=typeof module==='undefined'?{routes,pedigreeContext,familyHistoryReferrals,cancerSite,actionableVariant,fraternalTwinOf,closeBloodRelative}:require('./model');
 const context=model.pedigreeContext(f);
 function recommendations(tree,p,ruleContext=context){
  if(!p.living)return [];
  const indications=model.routes(tree,p,ruleContext).filter(r=>r.diagnosticCandidate||r.code.startsWith('R242')||r.code==='Reconcile laboratory reports');
  const referrals=model.familyHistoryReferrals(tree,p).filter(r=>r.action.startsWith('Review referral'));
  return [...indications.map(r=>({action:r.code,reason:r.reason})),...referrals.map(r=>({
   action:r.guideline+' · '+r.action,reason:r.evidence.map(e=>e.name+' · '+e.site+(e.age===null?'':' at '+e.age)+' ('+e.source+(e.reference?' '+e.reference:'')+')').join(', ')
  }))];
 }
 const actionNames=items=>[...new Set(items.map(r=>r.action))].sort();
 const baseline=new Map(f.people.map(p=>[p.id,recommendations(f,p)]));
 const current=new Map(f.people.map(p=>[p.id,actionNames(baseline.get(p.id))]));
 const queue=[];
 for(const p of f.people){
  const gaps=[],details=[];
  const ownActions=current.get(p.id);
  const twin=model.fraternalTwinOf(f,p);
  const subjects=f.people.filter(q=>q.living&&(q.id===p.id||q.id===twin?.id||model.closeBloodRelative(f,p,q)));
  function compare(patch,targets,keepEvidence=false,other=null){
   const replacement={...p,...patch};
   const tree={...f,people:f.people.map(q=>q.id===p.id?replacement:q.id===other?.id?other:q)};
   const ruleContext=patch.variantClass?model.pedigreeContext(tree):context;
   const changes=[],retained=[];
   for(const q of targets){
    const before=current.get(q.id),items=recommendations(tree,q.id===p.id?replacement:q.id===other?.id?other:q,ruleContext),after=actionNames(items);
    if(keepEvidence){
     const surviving=items.filter(r=>before.includes(r.action));
     if(surviving.length)retained.push({personId:q.id,name:q.name,recommendations:surviving});
    }
    const added=after.filter(x=>!before.includes(x)),removed=before.filter(x=>!after.includes(x));
    if(added.length||removed.length)changes.push({personId:q.id,name:q.name,added,removed});
   }
   return {changes,retained};
  }
  function tryDetail(question,assumption,patch,targets){
   const {changes}=compare(patch,targets);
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
  if(p.living&&p.age===null&&!p.diagnoses.length&&p.historyStatus!=='unaffected'){
   const adult={age:18},unaffected={historyStatus:'unaffected'};
   const singleActions=[...compare(adult,[p]).changes,...compare(unaffected,[p]).changes].flatMap(c=>c.added);
   const changes=compare({...adult,...unaffected},[p]).changes.map(c=>({...c,added:c.added.filter(a=>!singleActions.includes(a))})).filter(c=>c.added.length);
   if(changes.length)details.push({kind:'joint',question:'Is this person aged 18 or over, and is their personal cancer history negative?',
    assumption:'Confirming both facts adds the following review. Neither answer alone adds it.',changes});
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
    // Within each interval the current age predicates have identical truth values.
    const boundaries={breast:[40,45,60],colorectal:[40,50],endometrial:[40,50],'small bowel':[40],prostate:[50],pancreatic:[60,70],melanoma:[60]};
    if(Object.hasOwn(boundaries,site)){
     const max=p.age??120;
     const starts=[0,...boundaries[site].filter(age=>age<=max)];
     const bands=[];
     for(const [j,min] of starts.entries()){
      const end=(starts[j+1]??(max+1))-1;
      const {changes}=compare({diagnoses:p.diagnoses.map((x,k)=>k===i?{...x,age:min}:x)},subjects);
      const previous=bands.at(-1);
      if(previous&&JSON.stringify(previous.changes)===JSON.stringify(changes))previous.max=end;
      else bands.push({min,max:end,changes});
     }
     // A relative's early breast diagnosis can combine with a missing fact in the referral recipient.
     if(site==='breast'&&p.sex==='F'){
      const early={diagnoses:p.diagnoses.map((x,k)=>k===i?{...x,age:Math.min(39,max)}:x)};
      for(const q of subjects){
       if(q.id===p.id||q.diagnoses.length)continue;
       const ageMissing=q.age===null,historyMissing=q.historyStatus!=='unaffected';
       if(ageMissing===historyMissing)continue;
       const other=ageMissing?{...q,age:18}:{...q,historyStatus:'unaffected'};
       const alone=actionNames(recommendations(f,other));
       const earlyAlone=bands[0].changes.find(c=>c.personId===q.id)?.added??[];
       const joint=compare(early,[q],false,other).changes.map(c=>({...c,added:c.added.filter(a=>!alone.includes(a)&&!earlyAlone.includes(a))})).filter(c=>c.added.length);
       if(joint.length){
        const fact=ageMissing?'is at least 18':'has a confirmed negative personal cancer history';
        details.push({kind:'joint',question:'Was '+p.name+' diagnosed with '+d.site+' before 40, and is '+q.name+'’s '+(ageMissing?'adult age':'negative personal cancer history')+' confirmed?',
         assumption:'If the diagnosis occurred before 40 and '+q.name+' '+fact+', both answers together add the following review.',changes:joint});
       }
      }
     }
     const changes=bands[0].changes;
     // For a single band, knowing the precise age cannot distinguish two outcomes.
     if(bands.length>1||changes.length){
      const question=bands.length===2?'Was '+d.site+' diagnosed before age '+bands[1].min+'?':
       bands.length===1?'Can the age at diagnosis of '+d.site+' be confirmed?':'Which age range fits the '+d.site+' diagnosis?';
      const affected=new Map();
      for(const band of bands)for(const change of band.changes){
       const previous=affected.get(change.personId);
       affected.set(change.personId,previous?{...change,added:[...new Set([...previous.added,...change.added])],
        removed:[...new Set([...previous.removed,...change.removed])]}:change);
      }
      details.push({kind:'ageRanges',question,assumption:'Compare each possible diagnosis age with the current record.',bands,changes:[...affected.values()]});
     }
    }
   }
   if(d.source==='Family reported'){
    gaps.push('Confirmation of reported '+label);
    const {changes,retained}=compare({diagnoses:p.diagnoses.filter((_,j)=>j!==i)},subjects,true);
    const tested=new Set(subjects.map(q=>q.id));
    for(const q of f.people){
     if(!tested.has(q.id)&&current.get(q.id).length)retained.push({personId:q.id,name:q.name,recommendations:baseline.get(q.id)});
    }
    if(changes.length||retained.length)details.push({kind:'ruleOut',question:'Does the record confirm '+label+' as a primary diagnosis?',
     assumption:'If this reported diagnosis is ruled out',changes,retained});
   }
  });
  const downstream=new Set(plan.cascade.filter(r=>r.id===p.id).flatMap(r=>r.downstream));
  const affected=new Set(details.flatMap(d=>d.changes.map(c=>c.personId)));
  if(!ownActions.length&&!gaps.length&&!details.length)continue;
  const priority=ownActions.length?'Current recommendation':affected.size?'Decision-changing detail':'Missing information';
  details.sort((a,b)=>b.changes.length-a.changes.length||a.question.localeCompare(b.question));
  queue.push({id:p.id,name:p.name,priority,actions:ownActions,gaps:[...new Set(gaps)],details,
   downstreamCount:downstream.size,affectedCount:affected.size});
 }
 const tier={'Current recommendation':0,'Decision-changing detail':1,'Missing information':2};
 return queue.sort((a,b)=>tier[a.priority]-tier[b.priority]||b.downstreamCount-a.downstreamCount||
  b.affectedCount-a.affectedCount||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
if(typeof module!=='undefined')module.exports={familyReviewQueue};
