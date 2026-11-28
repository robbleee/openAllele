const makePerson=(id,name,sex,age,parents=[],diagnoses=[],extra={})=>({id,name,sex,age,parents,diagnoses,living:true,variant:'',risk:null,...extra});
const diagnosis=(site,age,source='Family reported',ref='')=>({site,age,source,ref});
function examples(){
 return [
 {name:'Morgan family',code:'FM–014',index:'s',people:[
 makePerson('g','Margaret','F',78,[],[diagnosis('Ovarian',53)]),
 makePerson('h','Peter','M',81),
 makePerson('m','Helen','F',56,['g','h'],[diagnosis('Breast',36,'Pathology report','DEMO-P17')],{variant:'BRCA1 · fictional lab report G17',dominant:true}),
 makePerson('a','Ruth','F',52,['g','h'],[diagnosis('Breast',44)]),
 makePerson('f','David','M',58),
 makePerson('s','Sophie','F',32,['m','f'],[],{risk:24}),
 makePerson('b','Daniel','M',29,['m','f'])]},
 {name:'Evans family',code:'FM–028',index:'e',people:[
 makePerson('l','Lucy','F',68,[],[diagnosis('Endometrial',48)]),
 makePerson('t','Thomas','M',70),
 makePerson('e','Eleanor','F',39,['l','t'],[diagnosis('Colorectal',37,'Pathology report','DEMO-P28')]),
 makePerson('j','James','M',43,['l','t'])]},
 griffithsFamily()];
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
  makePerson('elin','Elin','F',66,['mabli','emrys'],[pathology('Breast',38,'05'),registry('Ovarian',57,'06')],{variant:'BRCA1 · heterozygous pathogenic variant · fictional laboratory report G41',dominant:true}),
  makePerson('huw','Huw','M',68,['irene','oswyn'],[registry('Colorectal',51,'07')]),
  makePerson('gwen','Gwen','F',62,['mabli','emrys'],[reported('Breast',43)]),
  makePerson('aled','Aled','M',64,['mabli','emrys'],[reported('Pancreatic',null)],{living:false}),
  makePerson('nia','Nia','F',65,['irene','oswyn'],[pathology('Endometrial',49,'08')]),
  makePerson('bethan','Bethan','F',41,['gwen'],[reported('Breast',39)]),
  makePerson('carys','Carys','F',43,['elin','huw']),
  makePerson('owain','Owain','M',45),
  makePerson('lowri','Lowri','F',40,['elin','huw'],[pathology('Breast',36,'09')]),
  makePerson('rhys','Rhys','M',37,['elin','huw']),
  makePerson('ioan','Ioan','M',42,['nia'],[pathology('Colorectal',37,'10')]),
  makePerson('ffion','Ffion','F',20,['carys','owain']),
  makePerson('dylan','Dylan','M',16,['carys','owain']),
  makePerson('sian','Siân','F',15,['lowri'])
 ]};
}
function kinshipLabel(f,base,q){
 const sharedParent=(a,b)=>a.id!==b.id&&a.parents.some(key=>b.parents.includes(key));
 const byId=key=>f.people.find(member=>member.id===key);
 const term=(female,male,unknown)=>({F:female,M:male}[q.sex]||unknown);
 if(q.id===base.id)return 'Index patient';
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
const nhs='https://www.england.nhs.uk/wp-content/uploads/2018/08/rare-and-inherited-disease-eligibility-criteria-v9.2.pdf';
const nice='https://www.nice.org.uk/guidance/cg164/chapter/recommendations';
function ancestors(f,id,seen=new Set()){if(seen.has(id))return seen;seen.add(id);for(const p of f.people.find(x=>x.id===id)?.parents||[])ancestors(f,p,seen);return seen}
function related(f,p,q){const a=ancestors(f,p.id);return [...ancestors(f,q.id)].some(x=>a.has(x))}
function firstDegree(f,p,q){return p.parents.includes(q.id)||q.parents.includes(p.id)||(p.parents.length===2&&p.parents.every(id=>q.parents.includes(id)))}
const indicationBySite={
 'renal':'R224 · inherited renal cancer','kidney':'R224 · inherited renal cancer','renal cell':'R224 · inherited renal cancer',
 'melanoma':'R254 · familial melanoma','diffuse gastric':'R215 · hereditary diffuse gastric cancer','retinoblastoma':'R219 · retinoblastoma',
 'sarcoma':'R457 · sarcoma','gist':'R363 · inherited GIST predisposition'
};
function routes(f,p){
 const hits=[];const push=(code,reason)=>hits.push({code,reason});
 if(!p.living){push('Specialist review','Review stored material and available living affected relatives.');return hits}
 const carriers=f.people.filter(q=>q.id!==p.id&&q.variant&&related(f,p,q));
 if(!p.diagnoses.length&&!p.variant&&carriers.length&&p.age!==null&&p.age>=18)push('R242 · predictive review','Documented familial variant in '+carriers.map(x=>x.name).join(', ')+'. Verify the transmitting branch, intervening test results, consent and the original laboratory report.');
 for(const d of p.diagnoses){
 const site=d.site.trim().toLowerCase();const age=d.age;
 if(site==='breast'){
 const earlyRelative=f.people.find(q=>q.id!==p.id&&firstDegree(f,p,q)&&q.diagnoses.some(x=>x.site.toLowerCase()==='breast'&&x.age!==null&&x.age<45));
 const clues=[age!==null&&age<40&&'breast cancer before 40',p.sex==='M'&&'male breast cancer',age!==null&&age<45&&earlyRelative&&('first-degree relative '+earlyRelative.name+' also diagnosed before 45')].filter(Boolean);
 push('R208 · diagnostic review',clues.length?'Criterion indicated by '+clues.join(' and ')+'. Verify diagnoses and other directory requirements.':'Review pathology, bilateral disease, age, ancestry and family history against R208. Eligibility unresolved.');
 }else if(site.includes('ovarian'))push('R207 / R208 · diagnostic review','Confirm histology, grade and the breast cancer history before choosing an indication.');
 else if(/^(colorectal|colon|rectal|endometrial|small bowel)$/.test(site)){
 if(age!==null&&age<40)push('R211 · diagnostic review','Diagnosis before 40. Check the indication and tumour work-up with the genomic laboratory.');
 if(site!=='small bowel')push('R210 · Lynch review','Retrieve tumour MMR immunohistochemistry or MSI results and indicated follow-up before assessing germline eligibility.');
 }else if(/^(prostate|pancreatic)$/.test(site)){
 push(site==='prostate'?'R430 · inherited prostate cancer':'R367 · inherited pancreatic cancer','Review the site-specific diagnostic indication, histology and family structure.');
 push('R208 · overlapping indication','Consider the relevant family history and validated carrier probability or Manchester score before interpreting eligibility.');
 }
 else if(indicationBySite[site])push(indicationBySite[site],'Phenotype-matched directory entry. Verify histology, age and family criteria with clinical genetics.');
 else push('Specialist review',d.site+' is recorded. Match the phenotype to the current test directory with clinical genetics.');
 }
 if(!hits.length)push('Review required',p.variant?'A familial variant is already documented for this person. Review their existing result.':'No automatic testing indication established from the information entered.');
 return hits.filter((r,i)=>hits.findIndex(x=>x.code===r.code&&x.reason===r.reason)===i);
}
function riskBand(v){return v<17?'Near population':v<30?'Moderate':'High'}
function review(f,p){
 const checks=[];for(const d of p.diagnoses){
 if(d.age===null)checks.push('Ask the age at diagnosis of '+d.site.toLowerCase()+' cancer.');
 if(d.source==='Family reported')checks.push('Clarify the primary site and age for '+d.site.toLowerCase()+' cancer. If it changes testing or management, seek verification through the local registry or pathology pathway.');
 }
 if(!p.diagnoses.length)checks.push('Confirm whether the absence of recorded diagnoses reflects a negative personal cancer history.');
 const unverified=f.people.filter(q=>q.id!==p.id&&related(f,p,q)&&q.diagnoses.some(d=>d.source==='Family reported'));
 if(unverified.length)checks.push('Review family-reported diagnoses in '+unverified.map(q=>q.name).join(', ')+' if they influence this assessment.');
 return checks;
}
const relationshipSlots={mother:'F',father:'M',sister:'F',brother:'M',daughter:'F',son:'M','maternal aunt':'F','maternal uncle':'M','paternal aunt':'F','paternal uncle':'M'};
function parseHistory(text){
 return text.split(/[.;\n]+/).map(s=>s.trim()).filter(Boolean).map(raw=>{
 const m=raw.match(/^(?:my |the patient.s )?(maternal aunt|maternal uncle|paternal aunt|paternal uncle|mother|father|sister|brother|daughter|son)(?:\s+([A-Z][a-z'-]+))?\s+(?:had|has|was diagnosed with)\s+([a-zA-Z -]+?)\s+cancer(?:\s+at(?: age)?\s+(\d{1,3}))?$/i);
 if(!m||/\b(no|not|possible|suspected|and|or|maybe|metastatic)\b/i.test(m[3])||Number(m[4])>120)return {raw};
 return {raw,rel:m[1].toLowerCase(),name:m[2]||'',site:m[3].trim().replace(/^./,c=>c.toUpperCase()),age:m[4]?Number(m[4]):null};
 });
}
function addRelative(f,base,rel,name){
 const newP=(sex,label,parents=[])=>{const q=makePerson(crypto.randomUUID(),label,sex,null,parents);f.people.push(q);return q};
 const parent=(p,sex)=>{let q=f.people.find(x=>p.parents.includes(x.id)&&x.sex===sex);if(!q){if(p.parents.length>=2)throw Error('Review existing parents before adding this relationship.');q=newP(sex,'Unnamed '+(sex==='F'?'mother':'father'));p.parents.push(q.id)}return q};
 if(rel==='mother'||rel==='father'){const q=parent(base,relationshipSlots[rel]);if(name)q.name=name;return q}
 if(rel.includes(' ')){const [side,kind]=rel.split(' ');return addRelative(f,parent(base,side==='maternal'?'F':'M'),kind==='aunt'?'sister':'brother',name)}
 if(rel==='daughter'||rel==='son')return newP(relationshipSlots[rel],name||rel,[base.id]);
 if(!base.parents.length)parent(base,'F');
 return newP(relationshipSlots[rel],name||rel,[...base.parents]);
}
function matches(f,p,row){
 const sex=relationshipSlots[row.rel];let qs=[];
 if(['mother','father'].includes(row.rel))qs=f.people.filter(q=>p.parents.includes(q.id)&&q.sex===sex);
 else if(['son','daughter'].includes(row.rel))qs=f.people.filter(q=>q.parents.includes(p.id)&&q.sex===sex);
 else {const target=row.rel.includes(' ')?f.people.find(q=>p.parents.includes(q.id)&&q.sex===(row.rel.startsWith('maternal')?'F':'M')):p;
 if(target)qs=f.people.filter(q=>q.id!==target.id&&q.sex===sex&&q.parents.some(x=>target.parents.includes(x)))}
 return qs;
}
