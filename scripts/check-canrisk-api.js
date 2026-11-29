'use strict';
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {readCanRiskFile}=require('../public/canrisk-file');
const {parseCarrierReport}=require('../public/carrier');

// The hosted smoke test accepts only Cambridge's published example, never a workspace file.
async function calculateExample(token){
 const file=await readFile(path.join(__dirname,'fixtures','canrisk-example.txt'),'utf8');
 const [family]=readCanRiskFile(file);
 const endpoint='https://canrisk.org/boadicea/';
 if(!token)throw Error('Set KINFIELD_BWS_TOKEN in the local process environment to run the hosted calculation.');
 const body=new FormData();
 body.set('user_id','kinfield-test');
 body.set('mut_freq','UK');
 body.set('cancer_rates','UK');
 body.set('pedigree_data',new Blob([file],{type:'text/plain'}),'fictional-example.txt');
 const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Token '+token,Accept:'application/json'},body,redirect:'error',signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Object.assign(Error('Cambridge returned HTTP '+response.status+'. '+([401,403].includes(response.status)?'Check the account’s API access and token.':'Check the endpoint response with the CanRisk service team.')),{status:response.status});
 const result=parseCarrierReport(await response.json(),family,{id:family.index});
 return result;
}
module.exports={calculateExample};
if(require.main===module)calculateExample(process.env.KINFIELD_BWS_TOKEN).then(result=>{
 console.log('Hosted BOADICEA example verified. Model version: '+result.version+'; timestamp: '+result.timestamp);
}).catch(error=>{console.error(error.message);process.exitCode=1});
