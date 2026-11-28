'use strict';
const {parseCarrierReport}=require('../public/carrier');
function engineUrl() {
 if(!process.env.KINFIELD_BWS_URL||!process.env.KINFIELD_BWS_TOKEN)return null;
 const url=new URL(process.env.KINFIELD_BWS_URL);
 if(!['http:','https:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.username||url.password)return null;
 return url;
}
let running=0;
async function calculateCarrier(req,res,json) {
 const url=engineUrl();
 if(!url)return json(res,503,{error:'The CanRisk calculation engine is unavailable.'});
 if(req.method!=='POST')return json(res,405,{error:'POST required.'});
 if(req.headers['content-type']!=='application/json')return json(res,415,{error:'JSON required.'});
 if(running>=2)return json(res,429,{error:'The calculation engine is busy.'});
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>100000)return json(res,413,{error:'Pedigree file is too large.'});chunks.push(chunk)}
 let input;try{input=JSON.parse(Buffer.concat(chunks).toString())}catch{return json(res,400,{error:'Invalid input.'})}
 if(typeof input?.file!=='string'||!/^##CanRisk [1-4](?:\.0)?\s/m.test(input.file)||
   !/^[\w-]{1,100}$/.test(input.family||'')||!/^[\w-]{1,100}$/.test(input.person||''))return json(res,422,{error:'A reviewed CanRisk pedigree and target are required.'});
 const rows=input.file.trim().split(/\r?\n/).filter(line=>line.trim()&&!line.startsWith('#')).map(line=>line.trim().split(/\s+/));
 if(rows.length>250||rows.some(row=>row[0]!==input.family)||rows.filter(row=>row[2]==='1').length!==1||
   !rows.some(row=>row[2]==='1'&&row[3]===input.person))return json(res,422,{error:'The file must contain this family with this person as its sole target.'});
 if(running>=2)return json(res,429,{error:'The calculation engine is busy.'});
 running++;
 try{
  const form=new FormData();
  form.set('user_id','kinfield-demo');form.set('mut_freq','UK');form.set('cancer_rates','UK');
  form.set('pedigree_data',new Blob([input.file],{type:'text/plain'}),'family.canrisk');
  const result=await fetch(url,{method:'POST',redirect:'error',headers:{Authorization:'Token '+process.env.KINFIELD_BWS_TOKEN},body:form,signal:AbortSignal.timeout(24000)});
  if(!result.ok)return json(res,422,{error:'The model could not calculate this pedigree. Check eligibility, ages and the file format.'});
  const report=parseCarrierReport(await result.json(),{code:input.family},{id:input.person});
  return json(res,200,report);
 }catch{return json(res,502,{error:'The engine did not return a usable carrier result.'})}
 finally{running--}
}
module.exports={engineUrl,calculateCarrier};
