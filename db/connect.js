const {Pool}=require('pg');
const fs=require('node:fs');
const path=require('node:path');
function connect(){
  if(!process.env.DATABASE_URL) throw Error('DATABASE_URL is required');
  const ca=process.env.DATABASE_CA_CERT;
  const pool=new Pool({connectionString:process.env.DATABASE_URL,max:4,connectionTimeoutMillis:10000,
    ssl:ca?{ca,rejectUnauthorized:true}:process.env.DYNO?{rejectUnauthorized:false}:undefined});
  pool.on('error',()=>console.error('Idle database connection closed unexpectedly'));
  return pool;
}
async function migrate(db){
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(841701)');
    await client.query(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
    await client.query("INSERT INTO kinfield_seed(dataset,families) VALUES ('fictional-v1',$1) ON CONFLICT (dataset) DO UPDATE SET families=EXCLUDED.families WHERE kinfield_seed.families IS DISTINCT FROM EXCLUDED.families",[fs.readFileSync(path.join(__dirname,'seed.json'),'utf8')]);
    await client.query('COMMIT');
  }catch(err){await client.query('ROLLBACK');throw err}finally{client.release()}
}
module.exports={connect,migrate};
if(require.main===module){const db=connect();migrate(db).catch(()=>{console.error('Database migration failed');process.exitCode=1}).finally(()=>db.end())}
