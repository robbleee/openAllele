'use strict';

// CanRisk pedigree data files v1–4. Family IDs scope every individual and parent ID.
function readCanRiskFile(text){
 const fields=line=>line.includes('\t')?line.split('\t').map(s=>s.trim()):line.trim().split(/\s+/);
 const core='FamID Name Target IndivID FathID MothID Sex MZtwin Dead Age Yob BC1 BC2 OC PRO PAN Ashkn'.split(' ');
 const sites={BC1:'Breast',BC2:'Breast',OC:'Ovarian',PRO:'Prostate',PAN:'Pancreatic'};
 const trees=new Map();
 let version='',columns=null,metadata=[],current=null;
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  if(!line)continue;
  const fail=message=>{throw Error('Line '+(i+1)+': '+message)};
  if(/^##CanRisk\b/i.test(line)){
   const match=line.match(/^##CanRisk\s+([1-4](?:\.0)?)(?=\s|;|$)/i);
   if(!match)fail('Unsupported CanRisk version. Choose a v1–v4 pedigree file.');
   version=line;columns=null;current=null;metadata=[];continue;
  }
  if(!version)fail('Expected a CanRisk pedigree file beginning with ##CanRisk.');
  if(/^##FamID\s/i.test(line)){
   columns=fields(line.slice(2));
   const lower=columns.map(k=>k.toLowerCase());
   if(new Set(lower).size!==lower.length||core.some(k=>!lower.includes(k.toLowerCase())))fail('Missing or duplicate pedigree column.');
   current=null;continue;
  }
  if(line.startsWith('#')){
   if(current){current=null;metadata=[]}
   metadata.push(line);continue;
  }
  if(!columns)fail('Missing ##FamID column header.');
  const values=fields(line);
  if(values.length!==columns.length)fail('Expected '+columns.length+' fields, found '+values.length+'.');
  const row=Object.fromEntries(columns.map((k,j)=>[k.toLowerCase(),values[j]]));
  const cell=k=>row[k.toLowerCase()];
  const code=cell('FamID');
  if(!code||code.length>100)fail('Invalid family ID.');
  if(!current||current.code!==code){
   if(trees.has(code))fail('This family occurs in separate blocks.');
   if(current)metadata=[];
   current={name:'Family '+code,code,index:null,people:[],canrisk:{version,headers:[...metadata],columns:[...columns]}};
   trees.set(code,current);metadata=[];
  }
  const id=cell('IndivID'),name=cell('Name');
  if(!/^[\w-]{1,100}$/.test(id)||id==='0'||Object.hasOwn(Object.prototype,id)||id==='prototype')fail('Unsupported individual ID.');
  if(current.people.some(p=>p.id===id))fail('Duplicate individual ID '+id+' in '+code+'.');
  if(!name||name.length>240)fail('Invalid individual name.');
  if(!['0','1'].includes(cell('Target'))||!['0','1'].includes(cell('Dead'))||!['F','M'].includes(cell('Sex')))fail('Invalid target, vital status or sex.');
  if(cell('Target')==='1'){
   if(current.index!==null)fail('More than one target in '+code+'.');
   current.index=id;
  }
  const ageValue=(value,allowAU=false)=>{
   if(value==='0'||(allowAU&&value==='AU'))return null;
   if(!/^\d+$/.test(value)||Number(value)>120)fail('Invalid age for '+id+'.');
   return Number(value);
  };
  const age=ageValue(cell('Age')),diagnoses=[];
  for(const [column,site] of Object.entries(sites)){
   if(cell(column)==='0')continue;
   const onset=ageValue(cell(column),true);
   if(age!==null&&onset!==null&&onset>age)fail('Diagnosis occurs after last follow-up for '+id+'.');
   diagnoses.push({site,age:onset,source:'Family reported',ref:'CanRisk '+column});
  }
  const parents=[cell('FathID'),cell('MothID')].filter(k=>k!=='0');
  if(new Set(parents).size!==parents.length)fail('Duplicate biological parent for '+id+'.');
  const genes=columns.filter(k=>/^(BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13)$/i.test(k));
  const reported=genes.filter(k=>cell(k)!=='0:0'&&cell(k)!=='0').map(k=>k+' '+cell(k));
  const variant=reported.length?'CanRisk input · '+reported.join(', '):'';
  current.people.push({id,name,sex:cell('Sex'),age,parents,diagnoses,living:cell('Dead')==='0',variant,risk:null,canriskTwin:cell('MZtwin'),canriskValues:values});
  if(current.people.length>250||trees.size>100)fail('File exceeds Kinfield workspace limits.');
 }
 if(!trees.size)throw Error('The file contains no pedigree records.');
 for(const f of trees.values()){
  if(!f.index)throw Error(f.code+' has no designated target.');
  const people=new Map(f.people.map(p=>[p.id,p])),seen=new Set(),active=new Set();
  function visit(p){
   if(active.has(p.id))throw Error(f.code+' contains an ancestry cycle at '+p.id+'.');
   if(seen.has(p.id))return;
   active.add(p.id);
   for(const key of p.parents){
    if(!people.has(key))throw Error(f.code+': parent '+key+' of '+p.id+' is missing.');
    visit(people.get(key));
   }
   active.delete(p.id);seen.add(p.id);
  }
  f.people.forEach(visit);
  // Keep an immutable input for reopening the source pedigree after local edits.
  f.canrisk.original=[f.canrisk.version,...f.canrisk.headers,'##'+f.canrisk.columns.join('\t'),...f.people.map(p=>p.canriskValues.join('\t'))].join('\n')+'\n';
 }
 return Array.from(trees.values());
}

// Rebuild the imported family's model inputs from the current pedigree. Never
// synthesize a missing parent, invent a genotype, or change a model target silently.
function currentCanRiskInput(f){
 const data=f.canrisk,source=readCanRiskFile(data.original)[0];
 const people=new Map(f.people.map(p=>[p.id,p])),original=new Map(source.people.map(p=>[p.id,p]));
 const columns=data.columns.map(k=>k.toLowerCase());
 const ids=new Map();
 const usedIds=new Set(original.keys());
 let sequence=1;
 for(const p of f.people){
  let key=p.id;
  if(!original.has(key)&&(!/^[A-Za-z0-9]{1,7}$/.test(key)||usedIds.has(key))){
   do{key='K'+sequence++}while(usedIds.has(key));
  }
  ids.set(p.id,key);usedIds.add(key);
 }
 const out=[data.version,...data.headers,'##'+data.columns.join('\t')];
 if(f.index!==source.index)throw Error('The target changed. Review target-specific risk factors in CanRisk before exporting.');
 for(const p of f.people){
  const old=original.get(p.id);
  const fail=msg=>{throw Error(p.name+' · '+msg)};
  if(p.variant!==(old?.variant||'')||p.familialKey||p.variantClass&&p.variantClass!=='unreviewed')fail('The germline record changed. Reconcile the coded gene tests in CanRisk.');
  if(!['F','M'].includes(p.sex)||/[\t\r\n]/.test(p.name))fail('Sex or name cannot be represented in this file.');
  if(p.age===0)fail('CanRisk uses 0 for an unspecified follow-up age.');
  const values=old?[...old.canriskValues]:columns.map(k=>{
   if(k==='er:pr:her2:ck14:ck56')return '0:0:0:0:0';
   if(/^(brca[12]|palb2|atm|chek2|bard1|rad51[cd]|brip1|hoxb13)$/.test(k))return '0:0';
   if(!'famid name target individ fathid mothid sex mztwin dead age yob bc1 bc2 oc pro pan ashkn'.split(' ').includes(k))fail('Review the additional input column '+k+' before exporting a new person.');
   return '0';
  });
  const put=(k,v)=>{values[columns.indexOf(k)]=String(v)};
  put('famid',f.code);put('individ',ids.get(p.id));put('target',p.id===f.index?1:0);
  put('name',p.name);put('sex',p.sex);put('age',p.age??0);put('dead',p.living?0:1);
  if(p.parents.length===1)fail('CanRisk requires both biological parents or neither.');
  const parents=p.parents.map(k=>people.get(k));
  if(parents.length&&(!parents.some(q=>q?.sex==='M')||!parents.some(q=>q?.sex==='F')))fail('Review parental roles before export.');
  put('fathid',ids.get(parents.find(q=>q.sex==='M')?.id)??0);put('mothid',ids.get(parents.find(q=>q.sex==='F')?.id)??0);
  // Unchanged source cancers retain their exact slot (including BC2 and AU).
  if(JSON.stringify(p.diagnoses)!==JSON.stringify(old?.diagnoses||[])){
   const keys={breast:'bc1',ovarian:'oc',prostate:'pro',pancreatic:'pan'};
   for(const k of ['bc1','bc2','oc','pro','pan'])put(k,0);
   const used=new Set();
   for(const d of p.diagnoses){
    const site=d.site.toLowerCase().trim().replace(/ cancer$/,'');
    let k=keys[site];
    if(!k)fail('CanRisk has no diagnosis column for '+d.site+'.');
    if(site==='breast'&&d.ref==='CanRisk BC2')k='bc2';
    if(!k||used.has(k))fail('Confirm cancer laterality or repeated diagnoses in CanRisk.');
    if(d.age===0||d.tripleNegative)fail('Review the diagnosis age or tumour pathology in CanRisk.');
    used.add(k);put(k,d.age??'AU');
   }
  }
  out.push(values.join('\t'));
 }
 const output=out.join('\n')+'\n';
 readCanRiskFile(output);
 return output;
}
if(typeof module!=='undefined')module.exports={readCanRiskFile,currentCanRiskInput};
