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
  if(current.people.length>250||trees.size>100)fail('File exceeds openAllele workspace limits.');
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

const nativeCanRiskColumns='FamID Name Target IndivID FathID MothID Sex MZtwin Dead Age Yob BC1 BC2 OC PRO PAN Ashkn BRCA1 BRCA2 PALB2 ATM CHEK2 BARD1 RAD51D RAD51C BRIP1 HOXB13 ER:PR:HER2:CK14:CK56'.split(' ');
function canRiskData(f){
 return f.canrisk||{version:'##CanRisk 4.0',columns:nativeCanRiskColumns,headers:[]};
}
function canRiskSource(f){
 return f.canrisk?.original?readCanRiskFile(f.canrisk.original)[0]:{index:f.index,people:[]};
}
function canRiskExportIds(f){
 const code=f.canrisk?.original?f.code:String(f.code).replace(/[^a-zA-Z0-9]/g,'').slice(-13);
 const original=new Set(canRiskSource(f).people.map(p=>p.id));
 const ids=new Map(),used=new Set();
 for(const person of f.people){
  let key=person.id;
  if(!original.has(key)&&!(/^[A-Za-z0-9]{1,7}$/.test(key)&&key!=='0')){
   let hash=2166136261;
   for(const c of key)hash=Math.imul(hash^c.charCodeAt(0),16777619);
   key=(hash>>>0).toString(36).padStart(7,'0');
  }
  if(used.has(key))throw Error('Two people would have the same CanRisk ID. Review the identifiers before export.');
  used.add(key);ids.set(person.id,key);
 }
 return {code,ids};
}
function canRiskDiagnosisColumn(diagnosis){
 const normalise=typeof module!=='undefined'?require('./model').cancerSite:cancerSite;
 switch(normalise(diagnosis.site)){
  case 'breast':return diagnosis.ref==='CanRisk BC2'?'bc2':'bc1';
  case 'contralateral breast':return 'bc2';
  case 'ovarian':return 'oc';
  case 'pancreatic':return 'pan';
  case 'prostate':return 'pro';
  default:return null;
 }
}
// Rebuild the imported family's model inputs from the current pedigree. Never
// synthesize a missing parent, invent a genotype, or change a model target silently.
function currentCanRiskInput(f){
 const data=canRiskData(f),source=canRiskSource(f);
 const people=new Map(f.people.map(p=>[p.id,p])),original=new Map(source.people.map(p=>[p.id,p]));
 const columns=data.columns.map(k=>k.toLowerCase());
 const {code,ids}=canRiskExportIds(f);
 const out=[data.version,...data.headers,'##'+data.columns.join('\t')];
 if(f.index!==source.index)throw Error('The target changed. Review target-specific risk factors in CanRisk before exporting.');
 for(const p of f.people){
  const old=original.get(p.id);
  const fail=msg=>{throw Error(p.name+' · '+msg)};
  const codedVariant=p.canriskEdits?canRiskVariant(data.columns,modelPersonValues(data.columns,old,p)):old?.variant||'';
  const mapping=p.canriskLabMapping;
  if(mapping){
   if(mapping.evidence!==canRiskLabEvidence(p))fail('The laboratory evidence changed. Review the gene and test code again in CanRisk input.');
   validateCanRiskLabTest(p,data.columns,mapping.gene,mapping.code);
  }else if(p.variant!==codedVariant||p.familialKey||p.variantClass&&p.variantClass!=='unreviewed')fail('Review the laboratory finding and confirm its model gene and test code in CanRisk input.');
  if(!['F','M'].includes(p.sex)||/[\t\r\n]/.test(p.name))fail('Sex or name cannot be represented in this file.');
  if(p.age===0)fail('CanRisk uses 0 for an unspecified follow-up age.');
  const values=old?modelPersonValues(data.columns,old,p):columns.map(k=>{
   if(k==='er:pr:her2:ck14:ck56')return '0:0:0:0:0';
   if(/^(brca[12]|palb2|atm|chek2|bard1|rad51[cd]|brip1|hoxb13)$/.test(k))return '0:0';
   if(!'famid name target individ fathid mothid sex mztwin dead age yob bc1 bc2 oc pro pan ashkn'.split(' ').includes(k))fail('Review the additional input column '+k+' before exporting a new person.');
   return '0';
  });
  if(!old&&p.canriskEdits)for(const [k,v] of Object.entries(p.canriskEdits))values[columns.indexOf(k.toLowerCase())]=v;
  const put=(k,v)=>{values[columns.indexOf(k)]=String(v)};
  if(mapping)put(mapping.gene.toLowerCase(),mapping.code);
  put('famid',code);put('individ',ids.get(p.id));put('target',p.id===f.index?1:0);
  put('name',p.name);put('sex',p.sex);put('age',p.age??0);put('dead',p.living?0:1);
  if(p.parents.length===1)fail('CanRisk requires both biological parents or neither.');
  const parents=p.parents.map(k=>people.get(k));
  if(parents.length&&(!parents.some(q=>q?.sex==='M')||!parents.some(q=>q?.sex==='F')))fail('Review parental roles before export.');
  put('fathid',ids.get(parents.find(q=>q.sex==='M')?.id)??0);put('mothid',ids.get(parents.find(q=>q.sex==='F')?.id)??0);
  // Unchanged source cancers retain their exact slot (including BC2 and AU).
  if(JSON.stringify(p.diagnoses)!==JSON.stringify(old?.diagnoses||[])){
   for(const k of ['bc1','bc2','oc','pro','pan'])put(k,0);
   const used=new Set();
   for(const d of p.diagnoses){
    const k=canRiskDiagnosisColumn(d);
    if(!k)fail('CanRisk has no diagnosis column for '+d.site+'.');
    if(used.has(k))fail('Confirm cancer laterality or repeated diagnoses in CanRisk.');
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
if(typeof module!=='undefined')module.exports={readCanRiskFile,currentCanRiskInput,canRiskExportIds,canRiskData};

const canRiskFactors=[
 ['Menarche','Age at first period','age'],['Parity','Number of children','integer'],
 ['First_live_birth','Age at first live birth','age'],['Menopause','Age at menopause (N for pre-menopause)','menopause'],
 ['OC_use','Oral contraception (N, F:years or C:years)','oc'],['MHT_use','Menopausal hormone therapy','N F E C'],
 ['BMI','Body mass index','number'],['Alcohol','Alcohol (grams per day)','number'],['Height','Height (cm)','number'],
 ['BIRADS','BI-RADS density','a b c d 1 2 3 4'],['Stratus','Stratus density (%)','percent'],['Volpara','Volpara density (%)','percent'],
 ['TL','Tubal ligation','Y N'],['Endo','Endometriosis','Y N'],['Ethnicity','UK ethnic group; background','ethnicity'],
 ['PRS_BC','Breast polygenic risk score','prs'],['PRS_OC','Ovarian polygenic risk score','prs'],['PRS_PC','Prostate polygenic risk score','prs']
];
function canRiskFactorsForVersion(version){
 return canRiskFactors.filter(([key])=>key==='PRS_PC'?version>=4:version>=3||!['Stratus','Volpara','Ethnicity'].includes(key));
}
// Standard ONS group/background pairs published in the Cambridge v4 file specification.
const canRiskEthnicityGroups={
 'White':['English/Welsh/Scottish/Northern Irish/British','Irish','Gypsy or Irish Traveller','Any other White background, please describe'],
 'Mixed/Multiple ethnic groups':['White and Black Caribbean','White and Black African','White and Asian','Any other Mixed/Multiple ethnic background, please describe'],
 'Asian or Asian British':['Indian','Pakistani','Bangladeshi','Chinese','Any other Asian background, please describe'],
 'Black or Black British':['African','Caribbean','Any other Black/African/Caribbean background, please describe'],
 'Other ethnic group':['Arab','Any other ethnic group, please describe']
};
const canRiskEthnicityValues=['Unknown','NA',...Object.entries(canRiskEthnicityGroups).flatMap(([group,backgrounds])=>backgrounds.map(background=>group+';'+background))];
function codedCanRiskEthnicity(value){
 return canRiskEthnicityValues.find(v=>v.toLowerCase()===value.trim().toLowerCase());
}
function updateCanRiskFactor(headers,key,input){
 const type=canRiskFactors.find(f=>f[0]===key)?.[2];
 if(!type)throw Error('Unknown risk factor.');
 let value=input.trim();
 if(type==='ethnicity'&&value){
  value=codedCanRiskEthnicity(value);
  if(!value)throw Error('Open Edit risk factors, choose UK ethnic group and background, and select a standard category or Unspecified before calculating.');
 }
 if(value&&value!=='NA'){
  const numeric=/^(?:\d+\.?\d*|\.\d+)$/.test(value)&&Number.isFinite(Number(value));
  const integer=/^\d+$/.test(value);
  const age=integer&&Number(value)<=120;
  const prs=/^alpha=(0(?:\.\d+)?|1(?:\.0+)?),\s*zscore=(-?(?:\d+(?:\.\d+)?|\.\d+))$/.exec(value);
  const valid={integer,age,number:numeric,percent:numeric&&Number(value)<=100,menopause:age||value==='N',
   oc:/^(N|[FC]:\d+)$/.test(value),prs:!!prs&&Number.isFinite(Number(prs[2])),
   ethnicity:type==='ethnicity'};
  if(!(Object.hasOwn(valid,type)?valid[type]:type.split(' ').includes(value)))throw Error('Check the value for '+key+'.');
 }
 const prefix='##'+key.toLowerCase()+'=';
 const result=headers.filter(line=>!line.toLowerCase().startsWith(prefix));
 if(value)result.push('##'+key+'='+value);
 return result;
}
if(typeof module!=='undefined')module.exports.updateCanRiskFactor=updateCanRiskFactor;

function modelPersonValues(columns,original,person){
 const overrides={...person.canriskEdits};
 const mapping=person.canriskLabMapping;
 if(mapping&&mapping.evidence===canRiskLabEvidence(person))overrides[mapping.gene]=mapping.code;
 return columns.map((key,i)=>overrides[key]??original?.canriskValues[i]??(key.toLowerCase()==='er:pr:her2:ck14:ck56'?'0:0:0:0:0':/^(brca[12]|palb2|atm|chek2|bard1|rad51[cd]|brip1|hoxb13)$/i.test(key)?'0:0':'0'));
}
function canRiskLabEvidence(p){
 return JSON.stringify([p.variant||'',p.variantClass||'',p.labRef||'',p.familialKey||'',p.dominant===true]);
}
function validateCanRiskLabTest(p,columns,gene,code){
 if(!columns.includes(gene)||!/^(BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13)$/i.test(gene))throw Error('Choose a gene supported by this pedigree format.');
 const positive=['pathogenic','likely-pathogenic'].includes(p.variantClass);
 if((!positive&&p.variantClass!=='negative')||!p.labRef?.trim()||!p.variant?.trim())throw Error('This mapping needs a laboratory reference and a reviewed pathogenic, likely pathogenic or negative finding.');
 const named=(p.variant+' '+(p.familialKey||'')).toUpperCase().match(/\b(?:BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13)\b/g);
 if(named&&!named.includes(gene.toUpperCase()))throw Error('The selected gene differs from the gene named in the finding. Review the laboratory evidence.');
 const hox=gene.toUpperCase()==='HOXB13';
 const allowed=positive?(hox?['T:HET','T:HOM']:['S:P','T:P']):(hox?['T:N']:['S:N','T:N']);
 if(!allowed.includes(code))throw Error('The model test result must agree with the reviewed laboratory classification.');
}
function reconcileCanRiskLabTest(f,p,gene,code,confirmed){
 if(confirmed!==true)throw Error('Confirm the laboratory finding, test method and result before saving.');
 validateCanRiskLabTest(p,canRiskData(f).columns,gene,code);
 p.canriskLabMapping={gene,code,evidence:canRiskLabEvidence(p)};
}
if(typeof module!=='undefined')module.exports.reconcileCanRiskLabTest=reconcileCanRiskLabTest;
function canRiskVariant(columns,values){
 const entries=columns.flatMap((key,i)=>/^(BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13)$/i.test(key)&&!['0:0','0'].includes(values[i])?[key+' '+values[i]]:[]);
 return entries.length?'CanRisk input · '+entries.join(', '):'';
}
function setCanRiskIndividualField(f,p,key,value){
 const data=canRiskData(f);
 if(!data.columns.includes(key))throw Error('Unknown model field.');
 const k=key.toLowerCase(),isGene=/^(brca[12]|palb2|atm|chek2|bard1|rad51[cd]|brip1|hoxb13)$/.test(k);
 if(f.fraternalTwinPairs?.length&&(k==='mztwin'||k==='yob')){
  const twin=typeof module!=='undefined'?require('./model').fraternalTwinOf(f,p):fraternalTwinOf(f,p);
  if(twin){
   if(k==='mztwin'&&value!=='0')throw Error('Review the recorded fraternal twin relationship before assigning an identical twin group.');
   const year=typeof module!=='undefined'?require('./model').recordedBirthYear(f,twin):recordedBirthYear(f,twin);
   if(k==='yob'&&value!=='0'&&year&&year!==value)throw Error('The recorded fraternal twins must have the same year of birth.');
  }
 }
 if(isGene){
  const valid=k==='hoxb13'?/^(0:0|T:(HOM|HET|N))$/:/^(0:0|[ST]:[PN])$/;
  if(!valid.test(value))throw Error('Choose a supported genetic test and result.');
  if(p.labRef||p.familialKey||(p.variantClass&&p.variantClass!=='unreviewed'))throw Error('This record has reviewed laboratory evidence. Reconcile its classification before changing model test codes.');
 }else{
  const patterns={yob:/^(0|[1-9][0-9]{3})$/,ashkn:/^[01]$/,mztwin:/^[0-9A]$/,'er:pr:her2:ck14:ck56':/^[0NP](:[0NP]){4}$/};
  if(!patterns[k]?.test(value))throw Error('Invalid model input.');
 }
 const source=canRiskSource(f).people.find(person=>person.id===p.id);
 if(isGene&&p.variant&&p.variant!==canRiskVariant(data.columns,modelPersonValues(data.columns,source,p)))throw Error('Review the existing germline finding before changing its model test codes.');
 const base=source?.canriskValues[data.columns.indexOf(key)];
 const edits={...p.canriskEdits,[key]:value};
 if(value===base)delete edits[key];
 if(Object.keys(edits).length)p.canriskEdits=edits;else delete p.canriskEdits;
 if(isGene)p.variant=canRiskVariant(data.columns,modelPersonValues(data.columns,source,p));
 if(k==='mztwin')p.canriskTwin=value;
}
if(typeof module!=='undefined')module.exports.setCanRiskIndividualField=setCanRiskIndividualField;

const fraternalTwinDisclosure='CanRisk encodes identical twin groups only. The file includes the recorded parent links. Fraternal twin relationships stay in openAllele and are omitted from the CanRisk file.';
function reviewCanRiskCalculation(savedFamily,targetId=savedFamily.index){
 const supplement=typeof module!=='undefined'?require('./demo-canrisk').demoCalculationInputs:demoCalculationInputs;
 const {family:f,disclosures,geneTests,unaffected}=supplement(savedFamily);
 if(f.fraternalTwinPairs?.length)disclosures.push(fraternalTwinDisclosure);
 const target=savedFamily.people.find(p=>p.id===targetId);
 if(!target)throw Error('Select someone in the open tree to calculate.');
 const source=canRiskSource(f);
 const codedUnaffected=new Set(source.people.filter(p=>!p.diagnoses.length).map(p=>p.id));
 const originalIds=new Set(savedFamily.people.map(p=>p.id));
 const demoUnaffected=new Set(unaffected);
 const unreviewed=f.people.filter(p=>{
  if(!originalIds.has(p.id)&&p.demoModelParent)return false;
  if(p.diagnoses.length||p.historyStatus==='unaffected')return false;
  return p.historyStatus==='unknown'||(!codedUnaffected.has(p.id)&&!demoUnaffected.has(p.id));
 });
 if(unreviewed.length){
  const names=unreviewed.map(p=>p.name).join(', ');
  throw Error('Review personal cancer history for '+names+'. CanRisk would record these people as unaffected. Add known diagnoses or confirm an unaffected history in Edit person before calculating.');
 }
 if(demoUnaffected.size){
  const names=f.people.filter(p=>demoUnaffected.has(p.id)).map(p=>p.name);
  disclosures.push('The fictional case assumes no modelled cancers for '+names.join(', ')+'.');
 }
 const omitted=[];
 for(const p of f.people){
  const test=p.canriskLabMapping?null:geneTests.get(p.id);
  if(p.canriskLabMapping)disclosures.push(p.name+' · confirmed model test '+p.canriskLabMapping.gene+' '+p.canriskLabMapping.code+'.');
  if(test){
   const {gene,code}=test;
   if(p.canriskEdits?.[gene]&&p.canriskEdits[gene]!==code)throw Error(p.name+' · resolve the conflicting coded genetic test before calculating.');
   p.canriskEdits={...p.canriskEdits,[gene]:code};
   const columns=canRiskData(f).columns;
   p.variant=canRiskVariant(columns,modelPersonValues(columns,null,p));
   delete p.variantClass;delete p.familialKey;
   const [type,result]=code.split(':');
   disclosures.push('The fictional laboratory record for '+p.name+' is coded as '+gene+' '+code+' ('+(type==='S'?'mutation search':'direct test')+', '+(result==='P'?'positive':'negative')+').');
  }
  p.diagnoses=p.diagnoses.filter(d=>{
   if(canRiskDiagnosisColumn(d))return true;
   omitted.push(p.name+' · '+d.site+(d.age==null?' (age unknown)':' at '+d.age));
   return false;
  });
 }
 if(omitted.length)disclosures.push('CanRisk models breast, ovarian, prostate and pancreatic family history. The following diagnoses stay in openAllele and are excluded from this calculation: '+omitted.join('; ')+'.');
 if(targetId!==f.index){
  const headers=target.canriskFactorHeaders??[];
  if(!Array.isArray(headers)||headers.some(h=>typeof h!=='string'||!/^##[A-Za-z_]+=[^\r\n]*$/.test(h)))throw Error('Review the selected person’s risk factors.');
  f.canrisk={...canRiskData(f),headers};
  disclosures.push('The calculation target is '+target.name+'. '+(headers.length?'Their saved target risk factors are included.':'No target-specific risk factors are recorded for them.')+' The index person’s risk factors are excluded.');
 }
 let file=currentCanRiskInput(f);
 if(targetId!==f.index){
  const {ids}=canRiskExportIds(f);
  const columns=canRiskData(f).columns.map(k=>k.toLowerCase());
  const individual=columns.indexOf('individ'),flag=columns.indexOf('target');
  file=file.split('\n').map(line=>{
   if(!line||line.startsWith('#'))return line;
   const row=line.split('\t');
   row[flag]=row[individual]===ids.get(targetId)?'1':'0';
   return row.join('\t');
  }).join('\n');
 }
 const [modelFamily]=readCanRiskFile(file);
 const yobColumn=modelFamily.canrisk.columns.findIndex(k=>k.toLowerCase()==='yob');
 const incomplete=modelFamily.people.filter((p,i)=>!f.people[i].demoModelParent&&(!p.age||p.canriskValues[yobColumn]==='0'));
 if(incomplete.length)disclosures.push('Cambridge uses both age and year of birth to include a person’s disease history. Review the missing values for '+incomplete.map(p=>p.name).join(', ')+'.');
 return {file:calculationPedigree(file),disclosures,excludedDiagnoses:omitted};
}
function prepareCanRiskCalculation(f){return reviewCanRiskCalculation(f).file}
if(typeof module!=='undefined')Object.assign(module.exports,{prepareCanRiskCalculation,reviewCanRiskCalculation});

// Use the same deterministic projection to preview and verify the outgoing file.
function calculationPedigree(file){
 const families=readCanRiskFile(file);
 if(families.length!==1)throw Error('Choose a single family for the calculation.');
 const f=families[0],{version,headers,columns}=f.canrisk;
 if(!/^##CanRisk [1-4](?:\.0)?$/.test(version))throw Error('Review the additional information on the CanRisk version line before calculating.');
 const major=Number(version.match(/[1-4]/)[0]);
 const schema=nativeCanRiskColumns.filter(k=>(major>=2||k!=='BARD1')&&(major>=4||k!=='HOXB13'));
 if(columns.join(' ').toLowerCase()!==schema.join(' ').toLowerCase())throw Error('Check the v'+major+' model columns against the CanRisk specification before calculating.');
 const available=canRiskFactorsForVersion(major),seen=new Set();
 const rows=[version];
 for(const header of headers){
  if(!header.startsWith('##'))continue;
  const factor=available.find(([key])=>header.toLowerCase().startsWith('##'+key.toLowerCase()+'='));
  if(!factor)throw Error('This pedigree has an unrecognised risk factor. Review its CanRisk inputs before calculating.');
  if(seen.has(factor[0]))throw Error('Review the duplicate '+factor[0]+' value before calculating.');
  seen.add(factor[0]);
  const value=header.slice(header.indexOf('=')+1);
  rows.push(...updateCanRiskFactor([],factor[0],value));
 }
 const codedPatterns={Ashkn:/^[01]$/,MZtwin:/^[0-9A]$/,Yob:/^(?:0|[1-9][0-9]{3})$/,
  HOXB13:/^(?:0:0|T:(?:HOM|HET|N))$/,'ER:PR:HER2:CK14:CK56':/^[NP0](?::[NP0]){4}$/};
 const genePattern=/^(?:0:0|[ST]:[PN])$/;
 const ids=new Map(f.people.map((p,i)=>[p.id,String(i+1)]));
 rows.push('##'+schema.join('\t'));
 for(const p of f.people){
  const safe=schema.map((key,i)=>{
   const v=p.canriskValues[i];
   switch(key){
    case 'FamID':return 'F1';
    case 'Name':return 'P'+ids.get(p.id);
    case 'IndivID':return ids.get(p.id);
    case 'FathID':case 'MothID':return ids.get(v)||'0';
   }
   const pattern=codedPatterns[key]||(/^(?:BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1)$/.test(key)?genePattern:null);
   if(pattern&&!pattern.test(v))throw Error('Review the coded value for '+key+' before calculating.');
   // readCanRiskFile already validated the remaining sex, age, diagnosis and status columns.
   return v;
  });
  rows.push(safe.join('\t'));
 }
 return rows.join('\n')+'\n';
}
if(typeof module!=='undefined')module.exports.calculationPedigree=calculationPedigree;
