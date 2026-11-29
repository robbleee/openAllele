'use strict';
const {createHash}=require('node:crypto');
const {routes,review,pedigreeContext,familyHistoryReferrals}=require('../public/model');
const {validateFamilies}=require('./validate');
const {familialTransmission,carrierSummary,parseCarrierReport}=require('../public/carrier');
const {familyTestingPlan}=require('../public/testing-plan');
const ruleset='kinfield-england-2026-11-29.3';
const directory='https://www.england.nhs.uk/wp-content/uploads/2018/08/rare-and-inherited-disease-eligibility-criteria-v9.2.pdf';
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
function assess(families,revision){
 const invalid=validateFamilies(families);
 if(invalid)throw new Error(invalid);
 const inputHash=createHash('sha256').update(JSON.stringify(canonical(families))).digest('hex');
 return {revision,ruleset,inputHash,scope:'Fictional demo. Selected testing indications for clinician review.',source:directory,
  families:families.map(f=>{
   const context=pedigreeContext(f);
   return {code:f.code,name:f.name,index:f.index,testingPlan:familyTestingPlan(f),people:f.people.map(p=>({
    id:p.id,name:p.name,carrier:{transmission:familialTransmission(f,p),model:p.carrierReport?carrierSummary(parseCarrierReport(p.carrierReport,f,p)):null,
     models:Object.fromEntries(Object.entries(p.canriskCarriers||{}).map(([model,report])=>[model,carrierSummary(parseCarrierReport(report,f,p))]))},testing:routes(f,p,context),referrals:familyHistoryReferrals(f,p),checks:review(f,p,context),
    evidence:p.diagnoses.map(d=>({site:d.site,age:d.age,source:d.source,reference:d.ref}))
   }))};
  })};
}
module.exports={assess,ruleset};
