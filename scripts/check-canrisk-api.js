'use strict';
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {calculatePedigree}=require('../lib/hosted-canrisk');

// The hosted smoke test accepts only Cambridge's published example, never a workspace file.
async function calculateExample(token,model='breast'){
 // Prostate fixture: CCGE-BOADICEA/bws at 70aa1e6, bws/tests/data/batch/male.canrisk4.
 const fixture=model==='prostate'?'canrisk-prostate-example.txt':'canrisk-example.txt';
 const file=await readFile(path.join(__dirname,'fixtures',fixture),'utf8');
 const {carrier,outcome}=await calculatePedigree(token,model,file,'kinfield-test');
 if(!carrier&&model!=='prostate')throw Error('No carrier distribution in the example result.');
 return outcome?{...carrier,outcome}:carrier;
}
module.exports={calculateExample};
if(require.main===module)calculateExample(process.env.KINFIELD_BWS_TOKEN).then(result=>{
 console.log('Hosted BOADICEA example verified. Model version: '+result.version+'; timestamp: '+result.timestamp);
}).catch(error=>{console.error(error.message);process.exitCode=1});
