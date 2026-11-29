'use strict';
const {readCanRiskFile}=require('../public/canrisk-file');
const {parseCarrierReport,parseRiskReport}=require('../public/carrier');

async function calculatePedigree(token,model,file,userId='kinfield'){
 const [family]=readCanRiskFile(file);
 if(!['breast','ovarian'].includes(model))throw Error('Unsupported example model.');
 const endpoint=model==='breast'?'https://canrisk.org/boadicea/':'https://canrisk.org/ovarian/';
 if(!token)throw Error('Set KINFIELD_BWS_TOKEN in the local process environment to run the hosted calculation.');
 const body=new FormData();
 body.set('user_id',userId);
 body.set('mut_freq','UK');
 body.set('cancer_rates','UK');
 body.set('pedigree_data',new Blob([file],{type:'text/plain'}),'pedigree.txt');
 const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Token '+token,Accept:'application/json'},body,redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Object.assign(Error('Cambridge returned HTTP '+response.status+'. '+([401,403].includes(response.status)?'Check the account’s API access and token.':'Check the endpoint response with the CanRisk service team.')),{status:response.status});
 const raw=await response.json(),target={id:family.index};
 const subject=raw.pedigree_result?.find(row=>row.family_id===family.code&&row.proband_id===target.id);
 const carrier=subject&&(subject.mutation_probabilties||subject.mutation_probabilities)?parseCarrierReport(raw,family,target):null;
 const risk=parseRiskReport(raw,family,target);
 if(!carrier&&!risk)throw Error('No supported model result.');
 if(risk&&risk.disease!==model+' cancer risk')throw Error('Unexpected disease in result.');
 return {carrier,outcome:risk};
}
module.exports={calculatePedigree};
