'use strict';

// Both BWA exchange formats predate CanRisk. Cambridge's conversion table for
// the combined BRCA result is in CCGE-BOADICEA/bws, management/commands/convert.py.
function readPedigreeUpload(text){
 const read=typeof module==='undefined'?readCanRiskFile:require('./canrisk-file').readCanRiskFile;
 if(!/^\s*BOADICEA import pedigree/i.test(text))return read(text);
 const lines=text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g)||[];
 const start=lines.findIndex(line=>line.trim());
 const version=/^BOADICEA import pedigree file format (2\.0|4\.0)$/i.exec(lines[start].trim())?.[1];
 if(!version)throw Error('Choose a BOADICEA 2.0 or 4.0 pedigree file.');
 const header=lines.findIndex((line,i)=>i>start&&line.trim());
 if(header<0)throw Error('Missing BOADICEA column header.');
 const fields=line=>line.includes('\t')?line.trim().split('\t').map(s=>s.trim()):line.trim().split(/\s+/);
 const common='FamID Name Target IndivID FathID MothID Sex MZtwin Dead Age Yob 1stBrCa 2ndBrCa OvCa ProCa PanCa';
 const markers=['ER','PR','HER2','CK14','CK56'];
 const genes=['BRCA1','BRCA2','PALB2','ATM','CHEK2'];
 const columns=common.split(' ').concat(version==='2.0'?['Gtest','Mutn','Ashkn']:['Ashkn',...genes.flatMap(g=>[g+'t',g+'r'])],markers);
 const aliases={pedid:'famid',tgt:'target',twin:'mztwin',status:'dead','1brca':'1stbrca','2brca':'2ndbrca'};
 const keys=fields(lines[header]).map(k=>aliases[k.toLowerCase()]||k.toLowerCase());
 if(keys.length!==columns.length||columns.some((name,i)=>keys[i]!==name.toLowerCase()))throw Error('Unrecognised BOADICEA '+version+' column header. Check the column names and order.');
 const schema=(typeof module==='undefined'?canRiskData:require('./canrisk-file').canRiskData)({});
 const canRiskColumns='##'+schema.columns.join('\t');
 const batches=new Map();
 for(let i=header+1;i<lines.length;i++){
  if(!lines[i].trim())continue;
  const row=fields(lines[i]);
  const fail=message=>{throw Error('BOADICEA line '+(i+1)+': '+message)};
  if(row.length!==columns.length)fail('Expected '+columns.length+' columns, found '+row.length+'.');
  let tests;
  if(version==='2.0'){
   const type=row[16],mutation=row[17];
   if(type==='0'&&mutation==='0')tests=['0:0','0:0'];
   else{
    if(!['S','T'].includes(type)||!['N','1','2','3'].includes(mutation))fail('Check the combined BRCA test type and result.');
    tests=[type+':'+('13'.includes(mutation)?'P':'N'),type+':'+('23'.includes(mutation)?'P':'N')];
   }
  }else{
   tests=genes.map((gene,j)=>{
    const code=row[17+2*j]+':'+row[18+2*j];
    if(!/^(0:0|[ST]:[PN])$/.test(code))fail('Check the '+gene+' test type and result.');
    return code;
   });
  }
  const ancestry=row[version==='2.0'?18:16],pathology=row.slice(-5);
  if(!['0','1'].includes(ancestry))fail('Check the Ashkenazi ancestry code.');
  if(!/^[0-9A]$/.test(row[7]))fail('Check the identical twin group.');
  if(!/^(?:0|[1-9]\d{3})$/.test(row[10]))fail('Check the year of birth.');
  if(pathology.some(v=>!['0','N','P'].includes(v)))fail('Check the pathology marker values.');
  if(!batches.has(row[0]))batches.set(row[0],{original:[],converted:[]});
  const batch=batches.get(row[0]);
  batch.original.push(lines[i]);
  batch.converted.push([...row.slice(0,16),ancestry,...tests,...Array(10-tests.length).fill('0:0'),pathology.join(':')].join('\t'));
 }
 if(!batches.size)throw Error('The BOADICEA file contains no pedigree records.');
 if(batches.size>100)throw Error('The BOADICEA file exceeds the family limit.');
 return Array.from(batches.values(),batch=>{
  const [family]=read([schema.version,canRiskColumns,...batch.converted,''].join('\n'));
  family.canrisk.legacy={version,source:batches.size===1?text:lines.slice(0,header+1).concat(batch.original).join('')};
  return family;
 });
}
if(typeof module!=='undefined')module.exports={readPedigreeUpload};
