const test=require('node:test');
const assert=require('node:assert/strict');
const {readPedigreeUpload}=require('../public/boadicea-file');
const {readCanRiskFile,currentCanRiskInput}=require('../public/canrisk-file');

const base='FamID Name Target IndivID FathID MothID Sex MZtwin Dead Age Yob 1stBrCa 2ndBrCa OvCa ProCa PanCa';
const pathology='ER PR HER2 CK14 CK56';
const geneHeaders='Ashkn BRCA1t BRCA1r BRCA2t BRCA2r PALB2t PALB2r ATMt ATMr CHEK2t CHEK2r';
function file(version,rows){
 const middle=version==='2.0'?'Gtest Mutn Ashkn':geneHeaders;
 return ['BOADICEA import pedigree file format '+version,[base,middle,pathology].join(' ').replaceAll(' ','\t'),...rows,''].join('\r\n');
}
const row=(prefix,genes,markers='0 0 0 0 0')=>[prefix,genes,markers].join(' ').replaceAll(' ','\t');
const subject='ABC Ada 1 kid dad mum F 0 0 40 1986 31 AU 0 0 0';
const dad='ABC Father 0 dad 0 0 M 0 1 61 1941 0 0 0 0 0';
const mum='ABC Mother 0 mum 0 0 F 0 0 65 1961 0 0 0 0 0';
const cells=(f,p)=>Object.fromEntries(f.canrisk.columns.map((key,i)=>[key,p.canriskValues[i]]));

test('BWA 2.0 maps both combined BRCA results, ancestry, pathology, parental IDs and contralateral breast cancer',()=>{
 for(const type of ['S','T']){
  for(const [mutn,results] of Object.entries({N:'NN',1:'PN',2:'NP',3:'PP'})){
   const source='\uFEFF'+file('2.0',[row(subject,type+' '+mutn+' 1','N N P 0 N'),row(dad,'0 0 0'),row(mum,'0 0 0')]);
   const [f]=readPedigreeUpload(source);
   assert.equal(f.canrisk.legacy.source,source);
   const values=cells(f,f.people[0]);
   assert.equal(values.BRCA1,type+':'+results[0]);assert.equal(values.BRCA2,type+':'+results[1]);
   assert.equal(values.Ashkn,'1');assert.equal(values.BC2,'AU');
   assert.equal(values['ER:PR:HER2:CK14:CK56'],'N:N:P:0:N');
   assert.equal(values.PALB2,'0:0');assert.deepEqual(f.people[0].parents,['dad','mum']);
   const [again]=readCanRiskFile(currentCanRiskInput(f));
   assert.deepEqual(again.people.map(p=>p.canriskValues),f.people.map(p=>p.canriskValues));
  }
 }
});

test('BWA 4.0 retains five separate gene tests and each family’s own raw rows',()=>{
 const genes='0 T P S N T N S P 0 0',unused='0 0 0 0 0 0 0 0 0 0 0';
 const rows=[row(subject,genes),row(dad,unused),row(mum,unused)];
 const source=file('4.0',[...rows,...rows.map(s=>s.replace('ABC','DEF'))]);
 const families=readPedigreeUpload(source);
 assert.deepEqual(families.map(f=>f.code),['ABC','DEF']);
 for(const f of families){
  assert.deepEqual(readPedigreeUpload(f.canrisk.legacy.source).map(x=>x.code),[f.code]);
  const v=cells(f,f.people[0]);
  assert.deepEqual([v.BRCA1,v.BRCA2,v.PALB2,v.ATM,v.CHEK2,v.HOXB13],['T:P','S:N','T:N','S:P','0:0','0:0']);
 }
});

test('invalid legacy test codes, markers and unexpected columns produce specific review errors',()=>{
 assert.throws(()=>readPedigreeUpload(file('2.0',[row(subject,'0 3 1')])),/combined BRCA/);
 assert.throws(()=>readPedigreeUpload(file('4.0',[row(subject,'0 0 P 0 0 0 0 0 0 0 0')])),/BRCA1/);
 assert.throws(()=>readPedigreeUpload(file('2.0',[row(subject,'T 2 0','P U 0 0 0')])),/pathology/);
 assert.throws(()=>readPedigreeUpload(file('2.0',[]).replace('CK56','Unknown')),/column header/);
});
