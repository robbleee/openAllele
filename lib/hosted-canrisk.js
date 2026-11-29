'use strict';
const {canRiskRequestedSettings,canRiskEffectiveSettings}=require('../public/canrisk-settings');
const {readCanRiskFile}=require('../public/canrisk-file');
const {parseCarrierReport,parseRiskReport}=require('../public/carrier');

const modelEndpoints=new Map([
 ['breast','https://canrisk.org/boadicea/'],['ovarian','https://canrisk.org/ovarian/'],['prostate','https://canrisk.org/prostate/']
]);
async function calculatePedigree(token,model,file,userId='kinfield',options){
 const [family]=readCanRiskFile(file);
 const endpoint=modelEndpoints.get(model);
 if(!endpoint)throw Error('Unsupported CanRisk model.');
 if(model==='prostate'&&family.people.find(p=>p.id===family.index).sex!=='M'){
  const userMessage='The prostate model requires a target recorded as male.';
  throw Object.assign(Error(userMessage),{status:422,userMessage});
 }
 if(!token)throw Error('Set KINFIELD_BWS_TOKEN in the local process environment to run the hosted calculation.');
 const requested=canRiskRequestedSettings(model,options);
 const body=new FormData();
 body.set('user_id',userId);
 body.set('mut_freq','UK');
 body.set('cancer_rates',requested.cancerRates);
 for(const [gene,n] of Object.entries(requested.sensitivities))body.set(gene.toLowerCase()+'_mut_sensitivity',String(n));
 body.set('pedigree_data',new Blob([file],{type:'text/plain'}),'pedigree.txt');
 const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Token '+token,Accept:'application/json'},body,redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Object.assign(Error('Cambridge returned HTTP '+response.status+'. '+([401,403].includes(response.status)?'Check the account’s API access and token.':'Check the endpoint response with the CanRisk service team.')),{status:response.status});
 const raw=await response.json(),target={id:family.index};
 const subject=raw.pedigree_result?.find(row=>row.family_id===family.code&&row.proband_id===target.id);
 const carrier=subject&&(subject.mutation_probabilties||subject.mutation_probabilities)?parseCarrierReport(raw,family,target):null;
 if(carrier&&model==='prostate'){
  const keys=carrier.pedigree_result[0].mutation_probabilties.map(row=>Object.keys(row)[0]).sort().join(',');
  const expected=['BRCA1,BRCA2,HOXB13,no mutation','BRCA1,BRCA2,HOXB13_het,HOXB13_hom,no mutation'];
  if(!expected.includes(keys))throw Error('Unexpected prostate carrier panel.');
 }
 const risk=parseRiskReport(raw,family,target);
 if(!carrier&&!risk)throw Error('No supported model result.');
 if(risk&&risk.disease!==model+' cancer risk')throw Error('Unexpected disease in result.');
 return {carrier,outcome:risk,effectiveSettings:canRiskEffectiveSettings(model,requested,raw,subject)};
}
module.exports={calculatePedigree,modelEndpoints};
