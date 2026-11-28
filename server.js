const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {connect}=require('./db/connect');
const db=process.env.DATABASE_URL?connect():null;
const args=process.argv.slice(2);
const port=Number(process.env.PORT||args[args.indexOf('--port')+1])||3000;
const assets=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/model.js',['model.js','text/javascript']],['/scenario.js',['scenario.js','text/javascript']]]);
const complexDemo=require('./db/seed.json').find(f=>f.demoId==='griffiths');
const json=(res,status,obj)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(obj));
async function workspace(req,res){
  if(!db)return json(res,503,{error:'Database unavailable'});
  let token=(req.headers.cookie||'').match(/(?:^|;\s*)kinfield_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!token){
    if(req.method!=='GET')return json(res,401,{error:'Open the workspace first'});
    token=crypto.randomBytes(32).toString('hex');
    res.setHeader('Set-Cookie','kinfield_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000'+(process.env.DYNO?'; Secure':''));
  }
  const key=crypto.createHash('sha256').update(token).digest('hex');
  if(req.method==='GET'){
    const found=await db.query('SELECT version,families FROM kinfield_workspaces WHERE session_hash=$1',[key]);
    const row=found.rows[0]||(await db.query("SELECT 0 AS version,families FROM kinfield_seed WHERE dataset='fictional-v1'")).rows[0];
    if(!row)return json(res,503,{error:'Database has not been initialised'});
    // Earlier workspaces retain their edited families and receive the new example on read.
    if(!row.families.some(f=>f.demoId===complexDemo.demoId))row.families.push(complexDemo);
    return json(res,200,row);
  }
  if(req.method!=='PUT')return json(res,405,{error:'Unsupported method'});
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,415,{error:'JSON required'});
  const chunks=[];let bytes=0;
  for await(const chunk of req){bytes+=chunk.length;if(bytes>1024*1024)return json(res,413,{error:'Workspace too large'});chunks.push(chunk)}
  let body;try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{return json(res,400,{error:'Invalid JSON'})}
  if(!body||!Number.isSafeInteger(body.version)||body.version<0||!Array.isArray(body.families)||!body.families.length||!body.families.every(f=>Array.isArray(f?.people)&&f.people.some(p=>p?.id===f.index)))return json(res,400,{error:'Invalid workspace'});
  const data=JSON.stringify(body.families);
  const result=body.version===0?
    await db.query('INSERT INTO kinfield_workspaces(session_hash,families,version) VALUES($1,$2,1) ON CONFLICT DO NOTHING RETURNING version',[key,data]):
    await db.query('UPDATE kinfield_workspaces SET families=$2,version=version+1,updated_at=now() WHERE session_hash=$1 AND version=$3 RETURNING version',[key,data,body.version]);
  return result.rowCount?json(res,200,result.rows[0]):json(res,409,{error:'A newer version exists'});
}
http.createServer(async(req,res)=>{
 try{
  const url=req.url.split('?')[0];
  if(url==='/api/workspace')return await workspace(req,res);
  const asset=assets.get(url);
  if(!asset||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
  let data=fs.readFileSync(path.join(__dirname,'public',asset[0]));
  if(url==='/'&&db)data=data.toString().replace('<html lang="en-GB">','<html lang="en-GB" data-storage="postgres">');
  res.writeHead(200,{'Content-Type':asset[1]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{if(!res.headersSent)json(res,503,{error:'Service temporarily unavailable'});else res.end()}
}).listen(port,'0.0.0.0');
