const http=require('node:http');
const {guides,guideContent}=require('./lib/guides');
const fs=require('node:fs');
const path=require('node:path');
const {validateFamilies}=require('./lib/validate');
const {assess}=require('./lib/assessment');
const {connect}=require('./db/connect');
const db=(process.env.DATABASE_URL||process.env.DYNO)?connect():null;
const args=process.argv.slice(2);
const port=Number(process.env.PORT||args[args.indexOf('--port')+1])||3000;
const {engineUrl,calculateCarrier}=require('./lib/carrier-engine');
const accounts=require('./lib/accounts');
const assets=new Map([['/canrisk-settings.js',['canrisk-settings.js','text/javascript']],['/boadicea-file.js',['boadicea-file.js','text/javascript']],['/demo-canrisk.js',['demo-canrisk.js','text/javascript']],['/canrisk-file.js',['canrisk-file.js','text/javascript']],['/history-draft.js',['history-draft.js','text/javascript']],['/trees.js',['trees.js','text/javascript']],['/account.js',['account.js','text/javascript']],['/intake.js',['intake.js','text/javascript']],['/intake-ui.js',['intake-ui.js','text/javascript']],['/family-review.js',['family-review.js','text/javascript']],['/testing-plan.js',['testing-plan.js','text/javascript']],['/carrier.js',['carrier.js','text/javascript']],['/',['landing.html','text/html']],['/app',['index.html','text/html']],['/landing.css',['landing.css','text/css']],['/public-account.js',['public-account.js','text/javascript']],['/landing.js',['landing.js','text/javascript']],['/license',['../LICENSE','text/plain']],['/app.js',['app.js','text/javascript']],['/model.js',['model.js','text/javascript']],['/scenario.js',['scenario.js','text/javascript']]]);
assets.set('/session.js',['session.js','text/javascript']);
assets.set('/access.js',['access.js','text/javascript']);
assets.set('/walkthrough',['walkthrough.html','text/html']);
assets.set('/guide-images.js',['guide-images.js','text/javascript']);
for(const guide of guides.values()){
  for(const [, , image] of guide.sections){
    const file='guide-images/'+image+'.webp';
    assets.set('/'+file,[file,'image/webp']);
  }
}
const json=(res,status,obj)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(obj));
function accountCanRiskToken(account){
 if(!account)return null;
 return process.env['KINFIELD_CANRISK_'+accounts.hash(account.workspace_key).toUpperCase()]||null;
}
async function workspace(req,res,url,account){
  const key=account.workspace_key;
  const scope=accounts.hash('scope:'+key);
  const reporting=url.pathname==='/api/assessment';
  if(reporting&&req.method!=='GET')return json(res,405,{error:'Read-only resource'});
  if(req.method==='GET'){
    if(reporting&&url.searchParams.has('revision')){
      const revision=url.searchParams.get('revision');
      if(!/^[1-9][0-9]{0,8}$/.test(revision))return json(res,400,{error:'Invalid revision'});
      const stored=await db.query('SELECT assessment,recorded_at FROM kinfield_assessment_revisions WHERE session_hash=$1 AND version=$2',[key,Number(revision)]);
      return stored.rowCount?json(res,200,{...stored.rows[0].assessment,recordedAt:stored.rows[0].recorded_at}):json(res,404,{error:'No saved assessment for this revision'});
    }
    const found=await db.query('SELECT version,families FROM kinfield_workspaces WHERE session_hash=$1',[key]);
    const row=found.rows[0]||(await db.query("SELECT 0 AS version,families FROM kinfield_seed WHERE dataset='fictional-v1'")).rows[0];
    if(!row)return json(res,503,{error:'Database has not been initialised'});
    const error=validateFamilies(row.families);
    if(error)return json(res,422,{error});
    return json(res,200,reporting?assess(row.families,row.version):{...row,scope,account:account?.email||null,hasCanRiskConnection:!!accountCanRiskToken(account)});
  }
  if(req.method!=='PUT')return json(res,405,{error:'Unsupported method'});
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,415,{error:'JSON required'});
  const chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>1024*1024)return json(res,413,{error:'Workspace too large'});chunks.push(chunk)}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{return json(res,400,{error:'Invalid JSON'})}
  if(!body||!Number.isSafeInteger(body.version)||body.version<0)return json(res,400,{error:'Invalid workspace version'});
  if((account||body.scope!==undefined)&&body.scope!==scope)return json(res,409,{error:'Workspace changed. Reload before saving.'});
  const error=validateFamilies(body.families);
  if(error)return json(res,422,{error});
  const data=JSON.stringify(body.families);
  const report=JSON.stringify(assess(body.families,body.version+1));
  const write=body.version===0?
    'INSERT INTO kinfield_workspaces(session_hash,families,version) VALUES($1,$2,1) ON CONFLICT DO NOTHING RETURNING session_hash,version,families':
    'UPDATE kinfield_workspaces SET families=$2,version=version+1,updated_at=now() WHERE session_hash=$1 AND version=$4 RETURNING session_hash,version,families';
  const params=[key,data,report];
  if(body.version!==0)params.push(body.version);
  const result=await db.query('WITH saved AS ('+write+') INSERT INTO kinfield_assessment_revisions(session_hash,version,inputs,assessment) SELECT session_hash,version,families,$3::jsonb FROM saved RETURNING version',params);
  if(result.rowCount)return json(res,200,result.rows[0]);
  // An interrupted response can cause a retry of a write that already committed.
  const same=await db.query('SELECT version FROM kinfield_workspaces WHERE session_hash=$1 AND version=$2 AND families=$3::jsonb',[key,body.version+1,data]);
  return same.rowCount?json(res,200,same.rows[0]):json(res,409,{error:'A newer version exists'});
}
// Hosted calculations accept only the canonical file reviewed in the client.
const {canRiskRequestedSettings}=require('./public/canrisk-settings');
const {calculationPedigree}=require('./public/canrisk-file');
const {calculatePedigree,modelEndpoints}=require('./lib/hosted-canrisk');
const {calculateExample}=require('./scripts/check-canrisk-api');
async function hostedCalculation(req,res,account,tree=false){
 if(req.method!=='POST')return json(res,405,{error:'Use POST.'});
 res.setHeader('Cache-Control','no-store');
 if(tree?req.headers['x-kinfield-confirm']!=='send-reviewed-pedigree':req.headers['x-kinfield-example']!=='1')return json(res,403,{error:'Review and confirm the calculation in openAllele.'});
 if(req.headers['x-kinfield-scope']!==accounts.hash('scope:'+account.workspace_key))return json(res,403,{error:'Sign in to your openAllele workspace.'});
 const savedToken=accountCanRiskToken(account);
 const match=/^Token ([a-zA-Z0-9_-]{20,200})$/.exec(req.headers.authorization||'');
 const token=req.headers.authorization?match?.[1]:savedToken;
 if(!token)return json(res,401,{error:'Connect your own CanRisk account first.'});
 const model=req.headers['x-kinfield-model']||'breast';
 if(!modelEndpoints.has(model))return json(res,422,{error:'Select a supported model.'});
 let file,options;
 if(tree){
  try{options=canRiskRequestedSettings(model,JSON.parse(req.headers['x-kinfield-settings']||'{}'))}
  catch{return json(res,422,{error:'Review the cancer incidence and gene sensitivity settings.'})}
  if(req.headers['content-type']!=='text/plain')return json(res,415,{error:'A reviewed pedigree is required.'});
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>100000)return json(res,413,{error:'The pedigree exceeds the 100 kB limit.'});chunks.push(chunk)}
  file=Buffer.concat(chunks).toString();
  try{if(calculationPedigree(file)!==file)throw Error()}catch{return json(res,422,{error:'Review the de-identified pedigree before sending.'})}
 }
 try{return json(res,200,tree?await calculatePedigree(token,model,file,'kinfield',options):await calculateExample(token,model))}
 catch(err){
  if(err.status===403)return json(res,403,{error:'CanRisk declined access to the '+model+' model. Check model permissions for your Cambridge account.'});
  if(err.status===401)return json(res,401,{error:'Cambridge declined this token. Connect your CanRisk account again.'});
  if(err.userMessage)return json(res,err.status,{error:err.userMessage});
  if(err.status===400||err.status===422)return json(res,422,{error:'CanRisk declined the pedigree. Check the target’s eligibility, ages, years of birth and model inputs.'});
  return json(res,502,{error:'Cambridge did not return a verified result. Please try again.'});
 }
}
http.createServer(async(req,res)=>{
 try{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self' https://canrisk.org/auth-token/");
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/account'||url.pathname.startsWith('/api/account/'))return await accounts.authRoute(db,req,res,url,json);
  const legacyWorkspace=url.pathname==='/'&&['family','person','tab'].some(key=>url.searchParams.has(key));
  const toolPage=legacyWorkspace||url.pathname==='/app'||url.pathname==='/walkthrough';
  const toolApi=url.pathname.startsWith('/api/');
  if(toolPage||toolApi){
    const account=db&&await accounts.identity(db,req);
    if(!account){
      if(toolApi)return json(res,401,{error:'Sign in to use openAllele.'});
      if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Use GET.'});
      const register=url.searchParams.get('account')==='register';
      const title=register?'Register':'Sign in';
      url.searchParams.set('account',register?'login':'register');
      const switchUrl=url.pathname+'?'+url.searchParams.toString().replaceAll('&','&amp;');
      const copy=accounts.token(req,'kinfield_session')?'<label><input name="copyGuest" type="checkbox"> Copy this browser’s saved trees</label>':'';
      const html=fs.readFileSync(path.join(__dirname,'public/access.html'),'utf8')
        .replaceAll('{{title}}',title).replace('{{mode}}',register?'register':'login')
        .replace('{{passwordAttrs}}',register?'minlength="15" autocomplete="new-password"':'autocomplete="current-password"')
        .replace('{{registerFields}}',register?'<small>Use at least 15 characters.</small><label>Confirm password<input name="confirm" type="password" autocomplete="new-password" required></label>'+copy:'')
        .replace('{{switchLabel}}',register?'Already registered?':'New to openAllele?')
        .replace('{{switchTitle}}',register?'Sign in':'Register').replace('{{switchUrl}}',()=>switchUrl);
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});
      return res.end(req.method==='HEAD'?undefined:html);
    }
    if(['/api/workspace','/api/assessment'].includes(url.pathname))return await workspace(req,res,url,account);
    if(url.pathname==='/api/canrisk-calculate')return await hostedCalculation(req,res,account,true);
    if(url.pathname==='/api/canrisk-example')return await hostedCalculation(req,res,account);
    if(url.pathname==='/api/carrier')return await calculateCarrier(req,res,json);
  }
  const guide=guides.get(url.pathname);
  const asset=guide?['guide.html','text/html']:assets.get(legacyWorkspace?'/app':url.pathname);
  const isWorkspace=asset?.[0]==='index.html';
  if(!asset||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
  let data=fs.readFileSync(path.join(__dirname,'public',asset[0]));
  if(guide)data=data.toString().replace('{{title}}',guide.title).replace('{{intro}}',guide.intro).replace('{{guide}}',guideContent(url.pathname));
  if(isWorkspace&&engineUrl())data=data.toString().replace('<main>','<main data-carrier-engine>');
  if(isWorkspace&&db)data=data.toString().replace('<html lang="en-GB">','<html lang="en-GB" data-storage="postgres">');
  res.writeHead(200,{'Content-Type':asset[1]+(asset[1].startsWith('text/')?'; charset=utf-8':''),'Cache-Control':toolPage?'private, no-store':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{if(!res.headersSent)json(res,503,{error:'Service temporarily unavailable'});else res.end()}
}).listen(port,'0.0.0.0');
