'use strict';
const {canRiskRequestedSettings,canRiskEffectiveSettings}=require('../public/canrisk-settings');
const {parseCarrierReport,parseRiskReport}=require('../public/carrier');
const {fraternalPairError}=require('../public/model');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value,max,required=false) => typeof value === 'string' && value.length <= max && (!required || !!value.trim());
const age = value => value === null || (Number.isInteger(value) && value >= 0 && value <= 120);
const identifier = value => text(value,100,true) && /^[a-zA-Z0-9_-]+$/.test(value) &&
 !Object.hasOwn(Object.prototype,value) && value !== 'prototype';
const sources = ['Family reported','Registry record','Pathology report','Clinical record'];

function validNotes(notes){
 if(notes===undefined)return true;
 return Array.isArray(notes)&&notes.length<=100&&notes.every(n=>record(n)&&identifier(n.id)&&text(n.body,4000,true)&&text(n.updated,40,true)&&Number.isFinite(Date.parse(n.updated)))&&new Set(notes.map(n=>n.id)).size===notes.length;
}
function validLabMapping(mapping){
 if(!record(mapping)||!text(mapping.gene,12,true)||!text(mapping.code,8,true)||!text(mapping.evidence,16000,true))return false;
 if(!/^(BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13)$/i.test(mapping.gene)||!/^(?:[ST]:[PN]|T:HET|T:HOM)$/.test(mapping.code))return false;
 let snapshot;
 try{snapshot=JSON.parse(mapping.evidence)}catch{return false}
 return Array.isArray(snapshot)&&snapshot.length===5&&text(snapshot[0],2000,true)&&text(snapshot[1],32,true)&&text(snapshot[2],240,true)&&text(snapshot[3],240)&&typeof snapshot[4]==='boolean';
}
function validateFamilies(families){
 if(!Array.isArray(families))return 'A workspace must contain a list of trees.';
 if(families.length>100)return 'A workspace supports up to 100 families.';
 let total=0;
 for(const [i,f] of families.entries()){
  const prefix='Family '+(i+1)+': ';
  if(!record(f)||!text(f.name,240,true)||!identifier(f.index)||!Array.isArray(f.people)||!f.people.length)return prefix+'family name, index and people are required.';
  if(!validNotes(f.notes))return prefix+'invalid family note.';
  total+=f.people.length;
  if(f.people.length>250||total>1000)return prefix+'the demo supports 250 people per family and 1000 per workspace.';
  const people=new Map();
  for(const p of f.people){
   if(!record(p)||!identifier(p.id)||people.has(p.id))return prefix+'each person needs a unique identifier.';
   if(!text(p.name,240,true)||!['F','M','U'].includes(p.sex)||!age(p.age)||typeof p.living!=='boolean')return prefix+'check person details and ages.';
   if(!Array.isArray(p.parents)||p.parents.length>2||new Set(p.parents).size!==p.parents.length||!p.parents.every(identifier))return prefix+'check biological parent links.';
   if(!Array.isArray(p.diagnoses)||p.diagnoses.length>100||!text(p.variant,2000))return prefix+'check diagnoses and germline evidence.';
   if(p.risk!=null&&(!Number.isFinite(p.risk)||p.risk<0||p.risk>100))return prefix+'reference risk must be between 0 and 100.';
   if(p.historyStatus!==undefined&&!['unknown','unaffected'].includes(p.historyStatus))return prefix+'invalid personal history status.';
   if(p.diagnoses.length&&p.historyStatus==='unaffected')return prefix+'personal history conflicts with recorded diagnoses.';
   if(p.variantClass!==undefined&&!['unreviewed','pathogenic','likely-pathogenic','uncertain','negative'].includes(p.variantClass))return prefix+'invalid germline classification.';
   if(p.variantClass&&p.variantClass!=='unreviewed'&&(!p.variant.trim()||!text(p.labRef,240,true)))return prefix+'a classified finding needs a result and laboratory reference.';
   if(p.labRef!==undefined&&!text(p.labRef,240))return prefix+'invalid laboratory reference.';
   if(p.familialKey!==undefined&&!text(p.familialKey,240))return prefix+'invalid familial variant identifier.';
   if(p.dominant!==undefined&&typeof p.dominant!=='boolean')return prefix+'invalid inheritance field.';
   if(p.canriskLabMapping!==undefined&&!validLabMapping(p.canriskLabMapping))return prefix+'invalid laboratory model mapping.';
   if(p.canriskFactorHeaders!==undefined&&(!Array.isArray(p.canriskFactorHeaders)||p.canriskFactorHeaders.length>50||
    p.canriskFactorHeaders.some(h=>!text(h,512)||!/^##[A-Za-z_]+=[^\r\n]+$/.test(h))))return prefix+'invalid target risk factors.';
   if(p.canriskRuns!==undefined){
    if(!record(p.canriskRuns))return prefix+'invalid model settings.';
    for(const [model,run] of Object.entries(p.canriskRuns)){
     if(!['breast','ovarian','prostate'].includes(model)||!record(run)||!text(run.cancerRates,80,true)||!text(run.mutationFrequencies,80,true)||
      !Array.isArray(run.disclosures)||run.disclosures.length>1000||run.disclosures.some(note=>!text(note,100000)))return prefix+'invalid model input disclosure.';
     try{
      const requested=canRiskRequestedSettings(model,{cancerRates:run.cancerRates,sensitivities:run.sensitivities});
      const e=run.effective;
      if(run.mutationFrequencies!=='UK'||(e!==undefined&&!record(e)))return prefix+'invalid model settings.';
      if(e&&((e.mutationFrequencies==null)!==(e.geneFrequencies==null)))return prefix+'incomplete population settings.';
      const frequency=e?.mutationFrequencies==null?undefined:{[e.mutationFrequencies]:e.geneFrequencies};
      canRiskEffectiveSettings(model,requested,{cancer_incidence_rates:e?.cancerRates,mutation_sensitivity:e?.sensitivities},{mutation_frequency:frequency});
     }catch{return prefix+'invalid or unconfirmed model settings.'}
    }
   }
   if(p.canriskOutcomes!==undefined){
    if(!record(p.canriskOutcomes)||Object.keys(p.canriskOutcomes).length>3)return prefix+'invalid risk reports.';
    for(const [key,report] of Object.entries(p.canriskOutcomes)){
     try{if(parseRiskReport(report,f,p)?.disease!==key)return prefix+'risk report type mismatch.'}catch(err){return prefix+err.message}
    }
   }
   if(p.canriskCarriers!==undefined){
    if(!record(p.canriskCarriers))return prefix+'invalid carrier reports.';
    for(const [model,report] of Object.entries(p.canriskCarriers)){
     if(!['breast','ovarian','prostate'].includes(model))return prefix+'unknown carrier model.';
     try{parseCarrierReport(report,f,p)}catch(err){return prefix+err.message}
    }
   }
   if(p.carrierReport!==undefined){try{parseCarrierReport(p.carrierReport,f,p)}catch(err){return prefix+err.message}}
   for(const d of p.diagnoses){
    if(!record(d)||!text(d.site,200,true)||!age(d.age)||!sources.includes(d.source)||!text(d.ref,500,d.source!=='Family reported'))return prefix+'check the diagnosis, age and supporting record.';
    if(d.age!==null&&p.age!==null&&d.age>p.age)return prefix+'a diagnosis age exceeds the person’s recorded age.';
    if(d.tripleNegative!==undefined&&typeof d.tripleNegative!=='boolean')return prefix+'invalid pathology field.';
   }
   if(!validNotes(p.notes))return prefix+'invalid person note.';
   people.set(p.id,p);
  }
  if(f.historyDrafts!==undefined){
   const validDraft=d=>record(d)&&identifier(d.id)&&people.has(d.base)&&text(d.text,12000,true)&&Array.isArray(d.pending)&&d.pending.length<=250&&d.pending.every(x=>record(x)&&text(x.raw,12000,true)&&text(x.reason,180,true)&&(x.person===undefined||people.has(x.person)));
   if(!Array.isArray(f.historyDrafts)||f.historyDrafts.length>50||!f.historyDrafts.every(validDraft))return prefix+'invalid source history.';
  }
  if(!people.has(f.index))return prefix+'index person is missing.';
  if(f.fraternalTwinPairs!==undefined){
   const pairs=f.fraternalTwinPairs,paired=new Set();
   if(!Array.isArray(pairs)||pairs.length>Math.floor(people.size/2))return prefix+'invalid fraternal twin pairs.';
   for(const pair of pairs){
    if(!Array.isArray(pair)||pair.length!==2||pair.some(id=>!people.has(id)||paired.has(id)))return prefix+'check the fraternal twin links.';
    const error=fraternalPairError(f,people.get(pair[0]),people.get(pair[1]));
    if(error)return prefix+error;
    pair.forEach(id=>paired.add(id));
   }
  }
  const children=new Map(),remaining=new Map(),ready=[];
  for(const p of people.values()){
   remaining.set(p.id,p.parents.length);
   if(!p.parents.length)ready.push(p.id);
   for(const k of p.parents){
    if(!people.has(k))return prefix+'a biological parent is missing.';
    if(!children.has(k))children.set(k,[]);
    children.get(k).push(p.id);
   }
  }
  for(let n=0;n<ready.length;n++)for(const child of children.get(ready[n])||[]){
   const count=remaining.get(child)-1;remaining.set(child,count);if(!count)ready.push(child);
  }
  if(ready.length!==people.size)return prefix+'biological parent links contain a cycle.';
 }
 return null;
}
module.exports={validateFamilies};
