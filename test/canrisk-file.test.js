const test=require('node:test');
const assert=require('node:assert/strict');
const {readCanRiskFile,currentCanRiskInput}=require('../public/canrisk-file');
const {validateFamilies}=require('../lib/validate');
const {relativesOf}=require('../public/model');

function example(version=4){
 const cols='FamID Name Target IndivID FathID MothID Sex MZtwin Dead Age Yob BC1 BC2 OC PRO PAN Ashkn BRCA1 BRCA2 PALB2 ATM CHEK2'.split(' ');
 if(version>=2)cols.push('BARD1');
 cols.push('RAD51D','RAD51C','BRIP1');
 if(version===4)cols.push('HOXB13');
 cols.push('ER:PR:HER2:CK14:CK56');
 function row(data){return cols.map((k,i)=>data[k]??(i===cols.length-1?'0:0:0:0:0':i>=17?'0:0':'0')).join('\t')}
 const common={FamID:'Demo',FathID:'d',MothID:'m',Sex:'F',Age:35,MZtwin:'A'};
 return ['##CanRisk '+version+'.0','##BMI=22','##'+cols.join('\t'),
  row({...common,Name:'Alex',Target:1,IndivID:'a',BC1:'AU'}),
  row({...common,Name:'Ann',IndivID:'b'}),
  row({FamID:'Demo',Name:'Pat',IndivID:'d',Sex:'M'}),
  row({FamID:'Demo',Name:'Jo',IndivID:'m',Sex:'F',BRCA1:'S:P'})].join('\n')+'\n';
}
for(const v of [1,2,3,4])test('CanRisk v'+v+' input round trip, out-of-order parents and twin links',()=>{
 const text=example(v),[f]=readCanRiskFile('\uFEFF'+text.replaceAll('\n','\r\n'));
 assert.equal(validateFamilies([f]),null);
 assert.equal(currentCanRiskInput(f),text);
 assert.deepEqual(f.people[0].parents,['d','m']);
 assert.equal(f.people[0].diagnoses[0].age,null);
 assert.match(relativesOf(f,f.people[0]).find(q=>q.person.id==='b').relation,/Identical twin/);
 assert.match(f.people[3].variant,/BRCA1 S:P/);
 f.people[0].name='Sam';f.people[0].age=36;
 const changed=readCanRiskFile(currentCanRiskInput(f))[0];
 assert.equal(changed.people[0].name,'Sam');assert.equal(changed.people[0].age,36);
 assert.equal(f.canrisk.original,text);
});
test('family-scoped links and risk factors across multiple pedigrees',()=>{
 const text=example(),body=text.split('\n').filter(l=>l.startsWith('Demo')).join('\n');
 const [a,b]=readCanRiskFile(text+'##height=170\n'+body.replaceAll('Demo\t','Other\t'));
 assert.deepEqual(a.canrisk.headers,['##BMI=22']);assert.deepEqual(b.canrisk.headers,['##height=170']);
 assert.equal(b.index,'a');assert.equal(validateFamilies([a,b]),null);
});
test('malformed ancestry and ambiguous targets reject the import',()=>{
 const data=example();
 assert.throws(()=>readCanRiskFile(data.replace('a\td\tm','a\tx\tm')),/missing/);
 assert.throws(()=>readCanRiskFile(data.replace('a\td\tm','a\ta\tm')),/cycle/);
 assert.throws(()=>readCanRiskFile(data.replace('Ann\t0\tb','Ann\t1\tb')),/More than one target/);
 assert.throws(()=>readCanRiskFile(data.replace('Ann\t0\tb','Ann\t0\ta')),/Duplicate individual/);
});
test('changing a target factor preserves unrelated fields and original model inputs',()=>{
 const {updateCanRiskFactor}=require('../public/canrisk-file');
 const [f]=readCanRiskFile(example(4));
 f.canrisk.headers=updateCanRiskFactor(f.canrisk.headers,'BMI','25.5');
 f.canrisk.headers=updateCanRiskFactor(f.canrisk.headers,'Parity','0');
 assert.deepEqual(readCanRiskFile(currentCanRiskInput(f))[0].canrisk.headers,['##BMI=25.5','##Parity=0']);
 assert.deepEqual(readCanRiskFile(f.canrisk.original)[0].canrisk.headers,['##BMI=22']);
 assert.throws(()=>updateCanRiskFactor([], 'PRS_BC','alpha=3, zscore=1'));
 assert.deepEqual(updateCanRiskFactor(f.canrisk.headers,'BMI',''),['##Parity=0']);
});
test('native Kinfield trees export model fields and preserve both parental roles',()=>{
 const {setCanRiskIndividualField}=require('../public/canrisk-file');
 const f={code:'KF-0123456789AB',index:'daughter',people:[
  {id:'dad',name:'Dad',sex:'M',age:60,living:true,variant:'',parents:[],diagnoses:[]},
  {id:'mum',name:'Mum',sex:'F',age:59,living:true,variant:'',parents:[],diagnoses:[]},
  {id:'daughter',name:'Alex',sex:'F',age:30,living:true,variant:'',parents:['mum','dad'],diagnoses:[]}
 ]};
 setCanRiskIndividualField(f,f.people[2],'BRCA1','T:N');
 setCanRiskIndividualField(f,f.people[2],'Yob','1996');
 const [reloaded]=readCanRiskFile(currentCanRiskInput(f)),target=reloaded.people[2];
 assert.deepEqual(target.parents,['dad','mum']);assert.equal(target.id,reloaded.index);
 assert.equal(target.variant,'CanRisk input · BRCA1 T:N');
 assert.equal(target.canriskValues[10],'1996');
});

test('the reviewed calculation file strips identifiers and preserves the target and both parental links',()=>{
 const {calculationPedigree}=require('../public/canrisk-file');
 const source=require('node:fs').readFileSync(require.resolve('../scripts/fixtures/canrisk-example.txt'),'utf8');
 const file=calculationPedigree(source.replace('##FamID','# private comment\n##FamID'));
 const [original]=readCanRiskFile(source),[reviewed]=readCanRiskFile(file);
 assert.equal(calculationPedigree(file),file);
 assert.ok(!file.includes('private comment')&&!file.includes(original.code));
 const position=key=>String(original.people.findIndex(p=>p.id===key)+1);
 assert.equal(reviewed.index,position(original.index));
 original.people.forEach((p,i)=>{
  assert.equal(reviewed.people[i].name,'P'+(i+1));
  assert.deepEqual(reviewed.people[i].parents,p.parents.map(position));
  assert.deepEqual(reviewed.people[i].diagnoses,p.diagnoses);
 });
 assert.throws(()=>calculationPedigree(source.replace('##FamID','##Private=unreviewed\n##FamID')));
});

test('calculation distinguishes native unknown history from reviewed unaffected history',()=>{
 const {prepareCanRiskCalculation}=require('../public/canrisk-file');
 const p={id:'t',name:'Alex',sex:'F',age:50,living:true,parents:[],diagnoses:[],variant:'',canriskEdits:{Yob:'1976'}};
 const f={code:'Native',index:'t',people:[p]};
 assert.throws(()=>prepareCanRiskCalculation(f),/Review personal cancer history for Alex/);
 p.historyStatus='unknown';
 assert.doesNotThrow(()=>currentCanRiskInput(f));
 assert.throws(()=>prepareCanRiskCalculation(f),/Review personal cancer history for Alex/);
 p.historyStatus='unaffected';
 assert.equal(readCanRiskFile(prepareCanRiskCalculation(f))[0].people[0].diagnoses.length,0);
});

test('calculation preserves imported unaffected codes and checks new relatives and changed histories',()=>{
 const {prepareCanRiskCalculation}=require('../public/canrisk-file');
 const [f]=readCanRiskFile(example());
 assert.doesNotThrow(()=>prepareCanRiskCalculation(f));
 const ann=f.people[1];ann.historyStatus='unknown';
 assert.throws(()=>prepareCanRiskCalculation(f),/Review personal cancer history for Ann/);
 ann.historyStatus='unaffected';
 f.people[0].diagnoses=[];
 assert.throws(()=>prepareCanRiskCalculation(f),/Review personal cancer history for Alex/);
 f.people[0].historyStatus='unaffected';
 f.people.push({id:'new',name:'Sam',sex:'M',age:50,living:true,parents:[],diagnoses:[],variant:''});
 assert.throws(()=>prepareCanRiskCalculation(f),/Review personal cancer history for Sam/);
 f.people[4].diagnoses=[{site:'Prostate',age:43,source:'Family reported',ref:''}];
 assert.doesNotThrow(()=>prepareCanRiskCalculation(f));
});

test('calculation review validates v4 columns and coded ancestry',()=>{
 const {calculationPedigree}=require('../public/canrisk-file');
 const fixture=require('node:fs').readFileSync(require.resolve('../scripts/fixtures/canrisk-example.txt'),'utf8');
 assert.throws(()=>calculationPedigree(fixture.replace('CanRisk 2.0','CanRisk 4.0')),/v4 model columns/);
 const lines=fixture.trimEnd().split('\n'),row=lines[2].split('\t');
 row[16]='99';lines[2]=row.join('\t');
 assert.throws(()=>calculationPedigree(lines.join('\n')),/Ashkn/);
});
