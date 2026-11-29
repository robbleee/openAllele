const makePerson=(id,name,sex,age,parents=[],diagnoses=[],extra={})=>({id,name,sex,age,parents,diagnoses,living:true,variant:'',risk:null,...extra});
const diagnosis=(site,age,source='Family reported',ref='')=>({site,age,source,ref});
function examples(){
 return [
 {name:'Morgan family',code:'FM–014',index:'s',people:[
 makePerson('g','Margaret','F',78,[],[diagnosis('Ovarian',53)]),
 makePerson('h','Peter','M',81),
 makePerson('m','Helen','F',56,['g','h'],[diagnosis('Breast',36,'Pathology report','DEMO-P17')],{variant:'BRCA1 · fictional lab report G17',dominant:true,variantClass:'pathogenic',labRef:'DEMO-G17'}),
 makePerson('a','Ruth','F',52,['g','h'],[diagnosis('Breast',44)]),
 makePerson('f','David','M',58),
 makePerson('s','Sophie','F',32,['m','f'],[],{risk:24,historyStatus:'unaffected'}),
 makePerson('b','Daniel','M',29,['m','f'])]},
 {name:'Evans family',code:'FM–028',index:'e',people:[
 makePerson('l','Lucy','F',68,[],[diagnosis('Endometrial',48)]),
 makePerson('t','Thomas','M',70),
 makePerson('e','Eleanor','F',39,['l','t'],[diagnosis('Colorectal',37,'Pathology report','DEMO-P28')]),
 makePerson('j','James','M',43,['l','t'])]},
 griffithsFamily(), wynneFamily()];
}
function wynneFamily(){
 const key='DEMO-W52-BRCA2';
 const positive=ref=>({variant:'BRCA2 · heterozygous familial pathogenic variant',familialKey:key,
  dominant:true,variantClass:'pathogenic',labRef:ref});
 const unaffected={historyStatus:'unaffected'};
 return {demoId:'wynne',name:'Wynne family',code:'FM–052',index:'rhiannon',people:[
  makePerson('agnes','Agnes','F',89,[],[diagnosis('Breast',45,'Pathology report','DEMO-WP01')],positive('DEMO-W01')),
  makePerson('tomas','Tomas','M',68,['agnes'],[],unaffected),
  makePerson('delyth','Delyth','F',65,['agnes'],[diagnosis('Breast',48,'Pathology report','DEMO-WP02')],positive('DEMO-W02')),
  makePerson('idris','Idris','M',61,['agnes'],[],{...unaffected,variant:'Targeted test · familial BRCA2 variant absent',
   familialKey:key,variantClass:'negative',labRef:'DEMO-W03'}),
  makePerson('rhiannon','Rhiannon','F',46,['tomas'],[],unaffected),
  makePerson('osian','Osian','M',38,['delyth'],[],unaffected),
  makePerson('cerys','Cerys','F',34,['idris'],[],unaffected),
  makePerson('mari','Mari','F',22,['rhiannon'],[],unaffected)
 ]};
}
function griffithsFamily(){
 const reported=(site,age)=>diagnosis(site,age);
 const registry=(site,age,ref)=>diagnosis(site,age,'Registry record','DEMO-GR-'+ref);
 const pathology=(site,age,ref)=>diagnosis(site,age,'Pathology report','DEMO-GP-'+ref);
 return {demoId:'griffiths',name:'Griffiths family',code:'FM–041',index:'carys',people:[
  makePerson('mabli','Mabli','F',83,[],[registry('Breast',46,'01'),pathology('Ovarian',65,'02')],{living:false}),
  makePerson('emrys','Emrys','M',89,[],[reported('Prostate',78)]),
  makePerson('irene','Irene','F',76,[],[registry('Endometrial',47,'03'),registry('Colorectal',61,'04')],{living:false}),
  makePerson('oswyn','Oswyn','M',88),
  makePerson('elin','Elin','F',66,['mabli','emrys'],[pathology('Breast',38,'05'),registry('Ovarian',57,'06')],{variant:'BRCA1 · heterozygous pathogenic variant · fictional laboratory report G41',dominant:true,variantClass:'pathogenic',labRef:'DEMO-G41'}),
  makePerson('huw','Huw','M',68,['irene','oswyn'],[registry('Colorectal',51,'07')]),
  makePerson('gwen','Gwen','F',62,['mabli','emrys'],[reported('Breast',43)]),
  makePerson('aled','Aled','M',64,['mabli','emrys'],[reported('Pancreatic',null)],{living:false}),
  makePerson('nia','Nia','F',65,['irene','oswyn'],[pathology('Endometrial',49,'08')]),
  makePerson('bethan','Bethan','F',41,['gwen'],[reported('Breast',39)]),
  makePerson('carys','Carys','F',43,['elin','huw'],[],{historyStatus:'unaffected'}),
  makePerson('owain','Owain','M',45),
  makePerson('lowri','Lowri','F',40,['elin','huw'],[pathology('Breast',36,'09')]),
  makePerson('rhys','Rhys','M',37,['elin','huw']),
  makePerson('ioan','Ioan','M',42,['nia'],[pathology('Colorectal',37,'10')]),
  makePerson('ffion','Ffion','F',20,['carys','owain']),
  makePerson('dylan','Dylan','M',16,['carys','owain']),
  makePerson('sian','Siân','F',15,['lowri'])
 ]};
}
function recordedModelValue(f,p,name){
 const columns=Array.isArray(f.canrisk?.columns)?f.canrisk.columns:[];
 const index=columns.findIndex(key=>typeof key==='string'&&key.toLowerCase()===name.toLowerCase());
 return p.canriskEdits?.[columns[index]||name]??p.canriskValues?.[index];
}
function recordedBirthYear(f,p){
 const year=recordedModelValue(f,p,'Yob');
 return /^[1-9]\d{3}$/.test(year)?String(year):null;
}
function fraternalTwinOf(f,p){
 const pair=f.fraternalTwinPairs?.find(ids=>ids.includes(p.id));
 return pair?f.people.find(q=>q.id!==p.id&&pair.includes(q.id)):null;
}
function fraternalPairError(f,a,b){
 if(!a||!b||a===b)return 'Choose two different people in this family.';
 if([a,b].some(p=>[p.canriskTwin,recordedModelValue(f,p,'MZtwin')].some(code=>code&&code!=='0')))return 'Review the recorded identical twin group first.';
 if(a.parents.length!==b.parents.length||a.parents.some(id=>!b.parents.includes(id)))return 'Review their biological parents. Both twins must have the same recorded parents.';
 const yearA=recordedBirthYear(f,a),yearB=recordedBirthYear(f,b);
 if(yearA&&yearB&&yearA!==yearB)return 'The twins have different recorded years of birth.';
 return '';
}
function setFraternalTwin(f,p,mateId){
 const existing=fraternalTwinOf(f,p);
 if(mateId===existing?.id||!mateId&&!existing)return;
 const pairs=(f.fraternalTwinPairs||[]).filter(pair=>!pair.includes(p.id));
 if(mateId){
  const mate=f.people.find(q=>q.id===mateId),error=fraternalPairError(f,p,mate);
  if(error)throw Error(error);
  if(pairs.some(pair=>pair.includes(mateId)))throw Error('This person already has a recorded fraternal twin.');
  pairs.push([p.id,mateId].sort());
 }
 if(pairs.length)f.fraternalTwinPairs=pairs;else delete f.fraternalTwinPairs;
}
function identicalTwinOf(f,p){
 const code=p.canriskTwin;
 if(!/^[1-9A]$/.test(code))return null;
 const members=f.people.filter(q=>q.canriskTwin===code);
 if(members.length!==2)return null;
 const twin=members.find(q=>q.id!==p.id);
 return twin&&p.sex===twin.sex&&p.parents.length===twin.parents.length&&p.parents.every(id=>twin.parents.includes(id))?twin:null;
}
function kinshipLabel(f,base,q){
 const sharedParent=(a,b)=>a.id!==b.id&&a.parents.some(key=>b.parents.includes(key));
 const byId=key=>f.people.find(member=>member.id===key);
 const term=(female,male,unknown)=>({F:female,M:male}[q.sex]||unknown);
 if(q.id===base.id)return 'Index patient';
 if(identicalTwinOf(f,base)?.id===q.id)return term('Identical twin sister','Identical twin brother','Identical twin');
 if(fraternalTwinOf(f,base)?.id===q.id)return term('Fraternal twin sister','Fraternal twin brother','Fraternal twin');
 if(base.parents.includes(q.id))return term('Mother','Father','Parent');
 if(q.parents.includes(base.id))return term('Daughter','Son','Child');
 if(sharedParent(base,q))return term('Sister','Brother','Sibling');
 if(f.people.some(child=>child.parents.includes(base.id)&&child.parents.includes(q.id)))return 'Co-parent';
 for(const k of base.parents){
  const parent=byId(k),side={F:'Maternal ',M:'Paternal '}[parent.sex]||'';
  if(parent.parents.includes(q.id))return side+term('grandmother','grandfather','grandparent');
  if(sharedParent(parent,q))return side+term('aunt','uncle','parent’s sibling');
  if(q.parents.some(k=>sharedParent(parent,byId(k))))return side+'cousin';
 }
 if(q.parents.some(k=>sharedParent(base,byId(k))))return term('Niece','Nephew','Sibling’s child');
 return 'Family member';
}
function relativesOf(f,base){
 const people=new Map(f.people.map(q=>[q.id,q]));
 const children=new Map(f.people.map(q=>[q.id,[]]));
 for(const q of f.people)for(const key of q.parents)children.get(key)?.push(q.id);
 function ancestors(start){
  const distances=new Map([[start,0]]),queue=[start];
  for(const key of queue)for(const parent of people.get(key)?.parents||[]){
   if(!distances.has(parent)){distances.set(parent,distances.get(key)+1);queue.push(parent)}
  }
  return distances;
 }
 const fromBase=ancestors(base.id);
 // Record a shortest documented path for connections through a co-parent.
 const previous=new Map([[base.id,null]]),queue=[base.id];
 for(const key of queue)for(const next of [...people.get(key).parents,...children.get(key)]){
  if(!previous.has(next)){previous.set(next,key);queue.push(next)}
 }
 function generationTerm(distance,term){
  if(distance===1)return term;
  const grand='grand'+term.toLowerCase();
  if(distance===2)return grand;
  return (distance===3?'great-':(distance-2)+'× great-')+grand;
 }
 function label(q){
  const short=kinshipLabel(f,base,q);
  if(short!=='Family member'){
   if(['Brother','Sister','Sibling'].includes(short)&&q.parents.length===2&&base.parents.length===2&&q.parents.filter(k=>base.parents.includes(k)).length===1)return 'Half-'+short.toLowerCase();
   return short;
  }
  const terms=q.sex==='F'?['mother','daughter']:q.sex==='M'?['father','son']:['parent','child'];
  const fromPerson=ancestors(q.id);
  if(fromBase.has(q.id))return generationTerm(fromBase.get(q.id),terms[0]);
  if(fromPerson.has(base.id))return generationTerm(fromPerson.get(base.id),terms[1]);
  let best;
  for(const [key,up] of fromBase){
   const down=fromPerson.get(key);
   if(down!==undefined&&(!best||up+down<best.up+best.down))best={up,down};
  }
  if(best){
   const {up,down}=best;
   if(Math.min(up,down)===1){
    const term=up>down?({F:'aunt',M:'uncle'}[q.sex]||'parent’s sibling'):({F:'niece',M:'nephew'}[q.sex]||'sibling’s child');
    const great=Math.max(up,down)-2;
    return (great===1?'great-':great+'× great-')+term;
   }
   const degree=Math.min(up,down)-1,removed=Math.abs(up-down);
   const order=['','First','Second','Third','Fourth'][degree]||('Degree '+degree);
   return order+' cousin'+(removed===0?'':removed===1?' once removed':removed===2?' twice removed':' '+removed+' times removed');
  }
  const via=people.get(previous.get(q.id));
  return via?via.name+'’s '+kinshipLabel(f,via,q).toLowerCase():'Relationship not recorded';
 }
 return f.people.filter(q=>q.id!==base.id).map(q=>{
  const relation=label(q);
  return {person:q,relation:relation[0].toUpperCase()+relation.slice(1)};
 });
}
const nhs='https://www.england.nhs.uk/wp-content/uploads/2018/08/rare-and-inherited-disease-eligibility-criteria-v9.2.pdf';
const nice='https://www.nice.org.uk/guidance/cg164/chapter/recommendations';
function pedigreeContext(f){
 const people=new Map(f.people.map(p=>[p.id,p])), cache=new Map();
 function ancestors(id){
  if(cache.has(id))return cache.get(id);
  const found=new Set(),pending=[id];
  while(pending.length){
   const key=pending.pop();
   if(found.has(key))continue;
   found.add(key);
   for(const parent of people.get(key)?.parents||[])pending.push(parent);
  }
  cache.set(id,found);return found;
 }
 function related(p,q){
  const a=ancestors(p.id),b=ancestors(q.id);
  for(const key of a)if(b.has(key))return true;
  return false;
 }
 // A targeted negative can interrupt only the documented familial variant's path.
 function possibleTransmission(person,carrier){
  if(!related(person,carrier))return false;
  const key=carrier.familialKey?.trim();
  if(!key||!carrier.dominant)return true;
  const reachableAncestors=start=>{
   const seen=new Set(),pending=[start];
   while(pending.length){
    const member=pending.pop();
    if(seen.has(member.id))continue;
    if(member.variantClass==='negative'&&member.labRef?.trim()&&member.familialKey?.trim()===key)continue;
    seen.add(member.id);
    for(const id of member.parents)pending.push(people.get(id));
   }
   return seen;
  };
  const carrierSide=reachableAncestors(carrier);
  for(const key of reachableAncestors(person))if(carrierSide.has(key))return true;
  return false;
 }
 return {related,possibleTransmission,carriers:f.people.filter(actionableVariant)};
}
function related(f,p,q){return pedigreeContext(f).related(p,q)}
function actionableVariant(p){
 return Boolean(p.variant&&['pathogenic','likely-pathogenic'].includes(p.variantClass)&&typeof p.labRef==='string'&&p.labRef.trim());
}
function cancerSite(value){
 const site=value.trim().toLowerCase().replace(/\s+/g,' ').replace(/ cancer$/,'');
 return ({colon:'colorectal',rectal:'colorectal',ovary:'ovarian',pancreas:'pancreatic'})[site]||site;
}
function firstDegree(f,p,q){return p.parents.includes(q.id)||q.parents.includes(p.id)||(p.parents.length===2&&p.parents.every(id=>q.parents.includes(id)))}
function closeBloodRelative(f,p,q){
 if(p.id===q.id)return false;
 if(firstDegree(f,p,q)||p.parents.some(k=>q.parents.includes(k)))return true;
 const olderGeneration=(child,other)=>child.parents.some(key=>{
  const parent=f.people.find(member=>member.id===key);
  return parent.parents.includes(other.id)||(parent.parents.length===2&&other.parents.length===2&&parent.parents.every(k=>other.parents.includes(k)));
 });
 return olderGeneration(p,q)||olderGeneration(q,p);
}
// Selected adult family-history referral prompts, evaluated independently of germline testing routes.
function familyHistoryReferrals(f,p){
 if(!p.living||p.age===null||p.age<18)return [];
 const ovarian=[],breast=[];
 const twin=fraternalTwinOf(f,p);
 for(const q of f.people){
  if(q.id===p.id||!q.diagnoses.length)continue;
  const first=firstDegree(f,p,q)||twin?.id===q.id;
  if(!first&&!closeBloodRelative(f,p,q))continue;
  for(const d of q.diagnoses){
   const site=cancerSite(d.site);
   const evidence={personId:q.id,name:q.name,site:d.site,age:d.age,source:d.source,reference:d.ref};
   if(['ovarian','high grade ovarian','high-grade ovarian'].includes(site))ovarian.push(evidence);
   if(first&&site==='breast'&&(q.sex==='M'||(q.sex==='F'&&d.age!==null&&d.age<40)))breast.push({...evidence,criterion:q.sex==='M'?'male breast cancer':'female breast cancer before age 40'});
  }
 }
 const suggestions=[];
 if(ovarian.length)suggestions.push({
  guideline:'NICE NG241 §1.3.1',url:'https://www.nice.org.uk/guidance/ng241/chapter/Recommendations#assessing-the-risk-of-having-a-pathogenic-variant',
  action:'Review referral to clinical genetics',reason:'Ovarian cancer is recorded in a first- or second-degree biological relative. Review the family history and any previous genetics assessment.',evidence:ovarian
 });
 if(breast.length&&!p.diagnoses.some(d=>cancerSite(d.site)==='breast')){
  const historyConfirmed=p.historyStatus==='unaffected';
  suggestions.push({
   guideline:'NICE CG164 §1.3.3',url:nice+'#referral-from-primary-care',
   action:historyConfirmed?'Review referral to a secondary-care breast service':'Clarify personal breast cancer history',
   reason:(historyConfirmed?'':'Confirm the person has no personal breast cancer history before applying this referral criterion. ')+
    'First-degree family history includes '+[...new Set(breast.map(e=>e.criterion))].join(' and ')+'.',evidence:breast
  });
 }
 return suggestions;
}
function pancreaticClues(f,p,d){
 if(d.age===null||d.age>=70)return [];
 if(d.age<60)return ['diagnosis before 60'];
 const earlyAssociated=x=>['ovarian','high grade ovarian','high-grade ovarian'].includes(cancerSite(x.site))||
  (['breast','melanoma'].includes(cancerSite(x.site))&&x.age!==null&&x.age<60);
 const relatives=f.people.filter(q=>closeBloodRelative(f,p,q));
 const pancreatic=relatives.filter(q=>q.diagnoses.some(x=>cancerSite(x.site)==='pancreatic'));
 const early=pancreatic.filter(q=>q.diagnoses.some(x=>cancerSite(x.site)==='pancreatic'&&x.age!==null&&x.age<60));
 const other=relatives.filter(q=>q.diagnoses.some(earlyAssociated));
 const clues=[];
 if(p.diagnoses.some(earlyAssociated))clues.push('an additional qualifying personal cancer history');
 if(early.length)clues.push('early pancreatic cancer in '+early.map(q=>q.name).join(', '));
 if(pancreatic.length>=2)clues.push('pancreatic cancer in '+pancreatic.map(q=>q.name).join(', '));
 if(other.length>=2)clues.push('qualifying associated cancers in '+other.map(q=>q.name).join(', '));
 return clues;
}
const indicationBySite={
 'renal':'R224 · inherited renal cancer','kidney':'R224 · inherited renal cancer','renal cell':'R224 · inherited renal cancer',
 'melanoma':'R254 · familial melanoma','diffuse gastric':'R215 · hereditary diffuse gastric cancer','retinoblastoma':'R219 · retinoblastoma',
 'sarcoma':'R457 · sarcoma','gist':'R363 · inherited GIST predisposition'
};
function routes(f,p,context=pedigreeContext(f)){
 const hits=[];const push=(code,reason,diagnosticCandidate=false)=>hits.push(diagnosticCandidate?{code,reason,diagnosticCandidate}: {code,reason});
 if(!p.living){push('Specialist review','Review stored material and available living affected relatives.');return hits}
 const carriers=context.carriers.filter(q=>q.id!==p.id&&context.possibleTransmission(p,q));
 if(!p.diagnoses.length&&carriers.length&&!actionableVariant(p)){
  const refs=carriers.map(q=>q.name+' ('+q.labRef+')').join(', ');
  if(p.variant)push('Reconcile laboratory reports','Compare the person’s existing result with the exact familial finding in '+refs+'. Establish whether the same variant was tested.');
  else if(p.historyStatus==='unaffected'&&p.age!==null&&p.age>=18)push('R242 · predictive review','Familial finding in '+refs+'. Verify the transmitting branch, intervening test results, consent and the original report.');
  else push('Clarify predictive-testing context','Familial finding in '+refs+'. Check personal cancer history, age and the appropriate clinical genetics pathway.');
 }
 for(const d of p.diagnoses){
 const site=cancerSite(d.site);const age=d.age;
 if(site==='breast'){
 const earlyRelatives=f.people.filter(q=>q.id!==p.id&&firstDegree(f,p,q)&&q.diagnoses.some(x=>cancerSite(x.site)==='breast'&&x.age!==null&&x.age<45));
 const clues=[age!==null&&age<40&&'breast cancer before 40',age!==null&&age<60&&d.tripleNegative===true&&d.source!=='Family reported'&&d.ref&&'triple-negative breast cancer before 60',p.sex==='M'&&'male breast cancer',age!==null&&age<45&&earlyRelatives.length>0&&('first-degree relative(s) diagnosed before 45: '+earlyRelatives.map(q=>q.name+' ['+q.diagnoses.filter(x=>cancerSite(x.site)==='breast'&&x.age!==null&&x.age<45).map(x=>x.source+(x.ref?' '+x.ref:'')).join(', ')+']').join(', '))].filter(Boolean);
 push('R208 · diagnostic review',clues.length?'Criterion indicated by '+clues.join(' and ')+'. Source: '+d.source+(d.ref?' ('+d.ref+')':'')+'. Verify diagnoses and other directory requirements.':'Review pathology, bilateral disease, age, ancestry and family history against R208. Eligibility unresolved.',clues.length>0);
 }else if(['ovarian','high grade ovarian','high-grade ovarian'].includes(site))push('R207 / R208 · diagnostic review','Confirm histology, grade and the breast cancer history before choosing an indication.');
 else if(/^(colorectal|colon|rectal|endometrial|small bowel)$/.test(site)){
 if(age!==null&&age<40)push('R211 · diagnostic review','Diagnosis before 40. Check the indication and tumour work-up with the genomic laboratory.',true);
 if(site!=='small bowel'&&p.parents.length===2){
  const siblings=f.people.filter(q=>q.id!==p.id&&q.parents.length===2&&p.parents.every(k=>q.parents.includes(k)));
  const affected=siblings.filter(q=>q.diagnoses.some(x=>['colorectal','endometrial'].includes(cancerSite(x.site))));
  const early=affected.some(q=>q.diagnoses.some(x=>['colorectal','endometrial'].includes(cancerSite(x.site))&&x.age!==null&&x.age<50));
  if(affected.length>=2&&early)push('R211 · diagnostic review','Colorectal or endometrial cancer in the proband and at least two siblings ('+affected.map(q=>q.name).join(', ')+'), with a diagnosis before 50. Verify the documented sites, ages and relationships.',true);
 }
 if(site!=='small bowel')push('R210 · Lynch review','Retrieve tumour MMR immunohistochemistry or MSI results and indicated follow-up before assessing germline eligibility.');
 }else if(/^(prostate|pancreatic)$/.test(site)){
 const clues=site==='pancreatic'?pancreaticClues(f,p,d):age!==null&&age<50?['diagnosis before 50']:[];
 push(site==='prostate'?'R430 · inherited prostate cancer':'R367 · inherited pancreatic cancer',
  clues.length?'Criterion indicated by '+clues.join(' and ')+'. Diagnosis source: '+d.source+'. Verify the evidence before testing.':'Check the full directory criteria and missing personal or family details. Eligibility unresolved.',clues.length>0);
 const associated=site==='prostate'?['breast','high grade ovarian','high-grade ovarian','pancreatic']:['breast','high grade ovarian','high-grade ovarian','prostate'];
 const relevant=f.people.filter(q=>q.id!==p.id&&context.related(p,q)&&q.diagnoses.some(x=>associated.includes(cancerSite(x.site))));
 if(relevant.length)push('R208 · overlapping indication','Relevant family history in '+relevant.map(q=>q.name).join(', ')+'. Check histology and the required carrier probability or Manchester score.');

 }
 else if(indicationBySite[site])push(indicationBySite[site],'Phenotype-matched directory entry. Verify histology, age and family criteria with clinical genetics.');
 else push('Specialist review',d.site+' is recorded. Match the phenotype to the current test directory with clinical genetics.');
 }
 if(!hits.length)push('Review required',p.variant?'A laboratory result or note is already recorded. Check its classification and the exact variant tested.':'No automatic testing indication established from the information entered.');
 return hits.filter((r,i)=>hits.findIndex(x=>x.code===r.code&&x.reason===r.reason)===i);
}
function riskBand(v){return v<17?'Near population':v<30?'Moderate':'High'}
function review(f,p,context=pedigreeContext(f)){
 const checks=new Set();
 const diagnosisLabel=d=>d.site.trim()+(d.age===null?' (age at diagnosis unknown)':' at age '+d.age);
 for(const d of p.diagnoses){
  if(d.source==='Family reported'){
   const action=d.age===null?'Ask for the age at diagnosis and confirm the primary site':'Confirm the reported primary site and age';
   checks.add(action+' for the family-reported diagnosis of '+(d.age===null?d.site.trim():diagnosisLabel(d))+'. Seek verification if it affects this assessment.');
  }else if(d.age===null){
   checks.add('Check the age at diagnosis of '+d.site.trim()+' in the '+d.source.toLowerCase()+(d.ref?' ('+d.ref+')':'')+'.');
  }
 }
 if(p.variant&&!actionableVariant(p))checks.add('Review the germline finding, classification and original laboratory reference before considering cascade testing.');
 if(!p.diagnoses.length&&p.historyStatus!=='unaffected')checks.add('Confirm whether the absence of recorded diagnoses reflects a negative personal cancer history.');
 const relatives=[];
 for(const q of f.people){
  if(q.id===p.id||!context.related(p,q))continue;
  const reported=q.diagnoses.filter(d=>d.source==='Family reported');
  if(reported.length)relatives.push({person:q,reported,firstDegree:firstDegree(f,p,q),missingAge:reported.some(d=>d.age===null)});
 }
 relatives.sort((a,b)=>Number(b.firstDegree)-Number(a.firstDegree)||Number(b.missingAge)-Number(a.missingAge)||
  a.person.name.localeCompare(b.person.name)||a.person.id.localeCompare(b.person.id));
 const relativeChecks=relatives.map(({person,reported})=>{
  const diagnoses=[...new Set(reported.map(diagnosisLabel))];
  return 'Review the family history reported for '+person.name+' — '+diagnoses.join(', ')+'. Seek verification if it influences this assessment.';
 });
 return [...checks,...relativeChecks];
}
const relationshipSlots={mother:'F',father:'M',sister:'F',brother:'M',daughter:'F',son:'M',child:'U','maternal aunt':'F','maternal uncle':'M','paternal aunt':'F','paternal uncle':'M','maternal grandmother':'F','maternal grandfather':'M','paternal grandmother':'F','paternal grandfather':'M'};
function addRelative(f,base,rel,name){
 const newP=(sex,label,parents=[])=>{const q=makePerson(crypto.randomUUID(),label,sex,null,parents);f.people.push(q);return q};
 const parent=(p,sex)=>{let q=f.people.find(x=>p.parents.includes(x.id)&&x.sex===sex);if(!q){if(p.parents.length>=2)throw Error('Review existing parents before adding this relationship.');q=newP(sex,'Unnamed '+(sex==='F'?'mother':'father'));p.parents.push(q.id);const twin=fraternalTwinOf(f,p);if(twin)twin.parents=[...p.parents]}return q};
 if(rel==='mother'||rel==='father'){const q=parent(base,relationshipSlots[rel]);if(name)q.name=name;return q}
 if(rel.includes(' ')){
  const [side,kind]=rel.split(' '),via=parent(base,side==='maternal'?'F':'M');
  const sub={aunt:'sister',uncle:'brother',grandmother:'mother',grandfather:'father'}[kind];
  return addRelative(f,via,sub,name);
 }
 if(['child','daughter','son'].includes(rel))return newP(relationshipSlots[rel],name||rel,[base.id]);
 if(!base.parents.length)parent(base,'F');
 return newP(relationshipSlots[rel],name||rel,[...base.parents]);
}
function suggestedMatch(candidates,row){
 if(row.name){
  const named=candidates.filter(q=>q.name.toLowerCase()===row.name.toLowerCase());
  return named.length===1?named[0].id:'skip';
 }
 return (['mother','father'].includes(row.rel)||row.rel.includes('grand'))&&candidates.length===1?candidates[0].id:'skip';
}
function matches(f,p,row){
 const sex=relationshipSlots[row.rel];let qs=[];
 if(['mother','father'].includes(row.rel))qs=f.people.filter(q=>p.parents.includes(q.id)&&q.sex===sex);
 else if(['son','daughter','child'].includes(row.rel))qs=f.people.filter(q=>q.parents.includes(p.id)&&(row.rel==='child'||q.sex===sex));
 else {const target=row.rel.includes(' ')?f.people.find(q=>p.parents.includes(q.id)&&q.sex===(row.rel.startsWith('maternal')?'F':'M')):p;
 if(target&&row.rel.includes('grand'))return f.people.filter(q=>target.parents.includes(q.id)&&q.sex===sex);
 if(target)qs=f.people.filter(q=>q.id!==target.id&&q.sex===sex&&q.parents.some(x=>target.parents.includes(x)))}
 return qs;
}

if(typeof module!=='undefined')module.exports={closeBloodRelative,familyHistoryReferrals,relativesOf,routes,review,pedigreeContext,actionableVariant,cancerSite,examples,suggestedMatch,matches,addRelative,relationshipSlots,fraternalTwinOf,fraternalPairError,setFraternalTwin,recordedBirthYear};
