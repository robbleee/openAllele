'use strict';
// A prior for transmission along one documented line, conditional on a single
// carrier ancestor. Do not infer founder origin or independence of two paths.
function familialTransmission(family, target) {
 const people = new Map(family.people.map(member => [member.id, member]));
 const confirmed = member => ['pathogenic','likely-pathogenic'].includes(member.variantClass) &&
  member.dominant === true && member.variant && member.labRef?.trim();
 const groups = new Map();
 for (const source of family.people.filter(confirmed)) {
  const key = source.familialKey?.trim();
  const group = key ? 'key:' + key : 'person:' + source.id;
  if (groups.has(group)) continue;
  groups.set(group, true);
  const memo = new Map();
  function trace(member) {
   if (memo.has(member.id)) return memo.get(member.id);
   const exact = member.id === source.id || (key && member.familialKey?.trim() === key);
   let result = null;
   if (exact && confirmed(member)) result = {status:'documented', path:[member.id]};
   else if (exact && member.variantClass === 'negative' && member.labRef?.trim()) result = {status:'negative',path:[member.id]};
   else {
    const paths = member.parents.map(id => trace(people.get(id))).filter(Boolean);
    const open = paths.filter(item => item.status !== 'negative' && item.status !== 'blocked');
    if (open.length > 1 || open.some(item => item.status === 'complex')) result = {status:'complex'};
    else if (open.length) result = {status:'prior',path:[...open[0].path,member.id]};
    else if (paths.length) result = {status:'blocked'};
   }
   memo.set(member.id,result);
   return result;
  }
  const result = trace(target);
  if (result) {
   const origin = people.get(result.path?.[0]) || source;
   groups.set(group,{...result, variant:source.variant, reference:result.status==='negative'||confirmed(origin)?origin.labRef:source.labRef,
    ...(result.status==='prior' ? {percent:100 * 0.5 ** (result.path.length-1)} : {})});
  }
 }
 return [...groups.values()].filter(value => typeof value === 'object');
}
function carrierFamilyId(family) {return String(family.code||'').replace(/[^A-Za-z0-9_-]/g,'');}
function matchedCanRiskReport(report,family,person) {
 const fail = message => {throw Error(message)};
 if (!report || typeof report.version !== 'string' || !report.version.trim() || report.version.length>180 ||
     typeof report.timestamp!=='string' || report.timestamp.length>80 || !Number.isFinite(Date.parse(report.timestamp)))
  fail('The result needs a model version and calculation timestamp.');
 const warnings=report.warnings??[];
 if (!Array.isArray(warnings)||warnings.length>100||warnings.some(w=>typeof w!=='string'||w.length>1200))
  fail('The model warnings could not be read.');
 if (!carrierFamilyId(family)) fail('This pedigree needs a family code.');
 const results=Array.isArray(report.pedigree_result)?report.pedigree_result:[];
 let matches=results.filter(r=>r?.family_id===carrierFamilyId(family)&&r.proband_id===person.id);
 if(!matches.length&&family.people){
  const exportIds=typeof module!=='undefined'?require('./canrisk-file').canRiskExportIds:canRiskExportIds;
  const {code,ids}=exportIds(family);
  matches=results.filter(r=>r?.family_id===code&&r.proband_id===ids.get(person.id));
 }
 if(matches.length!==1) fail('Expected one result matching this family and person.');
 return {subject:matches[0],warnings};
}
const riskSeriesLabels={
 cancer_risks:'From current age',baseline_cancer_risks:'Baseline from current age',
 lifetime_cancer_risk:'From age 20',baseline_lifetime_cancer_risk:'Baseline from age 20',
 ten_yr_cancer_risk:'From age 40 to 50',baseline_ten_yr_cancer_risk:'Baseline from age 40 to 50',
 ten_yr_nhs_protocol:'NHS protocol'
};
function parseRiskReport(report,family,person){
 const {subject,warnings}=matchedCanRiskReport(report,family,person);
 const result={family_id:carrierFamilyId(family),proband_id:person.id};
 let disease=null;
 for(const field of Object.keys(riskSeriesLabels)){
  const rows=subject[field];if(rows==null)continue;
  if(!Array.isArray(rows)||rows.length>121)throw Error('Invalid CanRisk age series.');
  if(!rows.length)continue;
  let previous=-1;
  result[field]=rows.map(row=>{
   const key=Object.keys(row||{}).find(k=>['breast cancer risk','ovarian cancer risk','prostate cancer risk'].includes(k));
   const value=row?.[key],age=row?.age;
   if(!key||(disease&&key!==disease)||!Number.isInteger(age)||age<=previous||age>120||
    !Number.isFinite(value?.decimal)||value.decimal<0||value.decimal>1||!Number.isFinite(value.percent)||
    value.percent<0||value.percent>100||Math.abs(value.percent-100*value.decimal)>0.051)throw Error('Invalid age or probability in CanRisk results.');
   disease=key;previous=age;
   return {age,[key]:{decimal:value.decimal,percent:value.percent}};
  });
 }
 return disease?{disease,report:{version:report.version,timestamp:report.timestamp,warnings,pedigree_result:[result]}}:null;
}
function parseCarrierReport(report,family,person) {
 const {subject,warnings}=matchedCanRiskReport(report,family,person);
 const fail=message=>{throw Error(message)};
 const rows=subject.mutation_probabilties??subject.mutation_probabilities;
 const allowed=['BRCA1','BRCA2','PALB2','ATM','CHEK2','BARD1','RAD51C','RAD51D','BRIP1','HOXB13','HOXB13_hom','HOXB13_het','no mutation'];
 const values={};
 if (!Array.isArray(rows)||rows.length<2||rows.length>allowed.length) fail('No complete carrier distribution in this result.');
 for (const row of rows) {
  const keys=Object.keys(row||{}), gene=keys[0], value=row?.[gene];
  if(keys.length!==1||!allowed.includes(gene)||Object.hasOwn(values,gene)||!Number.isFinite(value?.decimal)||
    value.decimal<0||value.decimal>1||!Number.isFinite(value.percent)||value.percent<0||value.percent>100||
    Math.abs(value.percent-value.decimal*100)>0.051) fail('Invalid or duplicate gene probability.');
  values[gene]=value.decimal;
 }
 if(Object.hasOwn(values,'HOXB13_hom')!==Object.hasOwn(values,'HOXB13_het')||(Object.hasOwn(values,'HOXB13')&&Object.hasOwn(values,'HOXB13_het')))fail('Inconsistent HOXB13 genotype probabilities.');
 if (!Object.hasOwn(values,'no mutation')||Math.abs(Object.values(values).reduce((a,b)=>a+b,0)-1)>0.00001)
  fail('Carrier probabilities are incomplete or do not total 100%.');
 // Store only the matched carrier output, excluding unrelated subjects and risk data.
 return {version:report.version,timestamp:report.timestamp,warnings,
  pedigree_result:[{family_id:carrierFamilyId(family),proband_id:person.id,mutation_probabilties:rows.map(row=>{
   const [gene]=Object.keys(row);return {[gene]:{decimal:row[gene].decimal,percent:row[gene].percent}};
  })}]};
}
function carrierCategoryLabel(key){
 return ({HOXB13_hom:'HOXB13 · homozygous',HOXB13_het:'HOXB13 · heterozygous'})[key]||key;
}
function carrierSummary(report) {
 const genes=Object.assign({},...report.pedigree_result[0].mutation_probabilties);
 const anyPercent=(1-genes['no mutation'].decimal)*100;
 delete genes['no mutation'];
 return {anyPercent,genes:Object.entries(genes).map(([gene,v])=>({gene,percent:v.decimal*100})).sort((a,b)=>b.percent-a.percent),
  version:report.version,timestamp:report.timestamp,warnings:report.warnings};
}
if(typeof module!=='undefined')module.exports={familialTransmission,carrierFamilyId,parseCarrierReport,parseRiskReport,carrierSummary};
