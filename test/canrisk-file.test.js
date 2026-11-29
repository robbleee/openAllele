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
test('native openAllele trees export model fields and preserve both parental roles',()=>{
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

test('a calculation for a relative uses only that relative’s target risk factors',()=>{
 const {reviewCanRiskCalculation}=require('../public/canrisk-file');
 const [f]=readCanRiskFile(example());
 const ann=f.people[1];ann.canriskFactorHeaders=['##Parity=2','##BMI=27'];
 const before=structuredClone(f);
 const {file,disclosures}=reviewCanRiskCalculation(f,ann.id);
 const [sent]=readCanRiskFile(file);
 assert.equal(sent.index,sent.people[1].id);
 assert.deepEqual(sent.canrisk.headers,['##Parity=2','##BMI=27']);
 assert.match(disclosures.join(' '),/index person’s risk factors are excluded/);
 assert.deepEqual(f,before);
 assert.deepEqual(readCanRiskFile(reviewCanRiskCalculation(f,f.people[2].id).file)[0].canrisk.headers,[]);
 assert.deepEqual(readCanRiskFile(reviewCanRiskCalculation(f).file)[0].canrisk.headers,['##BMI=22']);
 assert.throws(()=>reviewCanRiskCalculation(f,'missing'),/Select someone/);
});

test('open-tree calculation flags out-of-model diagnoses while retaining the full clinical record',()=>{
 const {reviewCanRiskCalculation}=require('../public/canrisk-file');
 const [f]=readCanRiskFile(example());
 f.people[0].diagnoses.push({site:'Colorectal',age:31,source:'Pathology report',ref:'fictional'});
 const before=structuredClone(f);
 const {file,disclosures}=reviewCanRiskCalculation(f);
 assert.deepEqual(f,before);
 assert.match(disclosures.join(' '),/Alex · Colorectal at 31/);
 assert.doesNotMatch(file,/Colorectal|fictional/);
 assert.deepEqual(readCanRiskFile(file)[0].people[0].diagnoses.map(d=>d.site),['Breast']);
});

test('the four built-in fictional pedigrees prepare for calculation without editing the saved trees',()=>{
 const {reviewCanRiskCalculation}=require('../public/canrisk-file');
 const {examples}=require('../public/model');
 for(const f of examples()){
  const before=structuredClone(f);
  const {file,disclosures}=reviewCanRiskCalculation(f);
  const [sent]=readCanRiskFile(file);
  assert.deepEqual(f,before);
  assert.equal(sent.index,sent.people[f.people.findIndex(p=>p.id===f.index)].id);
  assert.equal(sent.people.filter(p=>p.parents.length===1).length,0);
  assert.equal(sent.people.filter(p=>p.id===sent.index).length,1);
  for(const [i,p] of f.people.entries()){
   if(p.labRef&&['negative','pathogenic'].includes(p.variantClass)){
    assert.match(sent.people[i].variant,p.variantClass==='negative'?/T:N/:/[ST]:P/);
    assert.ok(disclosures.some(text=>text.includes(p.name)&&text.includes('laboratory')));
   }
  }
 }
});

test('confirmed lab mappings preserve native evidence, reject incompatible classifications and invalidate on evidence edits',()=>{
 const {reconcileCanRiskLabTest,reviewCanRiskCalculation}=require('../public/canrisk-file');
 const p={id:'target',name:'Index',sex:'F',age:43,parents:[],living:true,diagnoses:[],historyStatus:'unaffected',variant:'Familial BRCA2 finding',
  variantClass:'likely-pathogenic',labRef:'fictional-ref',familialKey:'variant-1',dominant:true};
 const f={name:'Lab fixture',code:'Lab1',index:p.id,people:[p]};
 const original=structuredClone(p);
 assert.throws(()=>currentCanRiskInput(f),/confirm its model gene/);
 assert.throws(()=>reconcileCanRiskLabTest(f,p,'BRCA2','T:P',false),/Confirm the laboratory/);
 assert.throws(()=>reconcileCanRiskLabTest(f,p,'BRCA2','T:N',true),/must agree/);
 assert.throws(()=>reconcileCanRiskLabTest(f,p,'BRCA1','T:P',true),/differs from the gene/);
 for(const classification of ['uncertain','unreviewed']){
  p.variantClass=classification;assert.throws(()=>reconcileCanRiskLabTest(f,p,'BRCA2','T:P',true),/needs a laboratory reference/);
 }
 p.variantClass='likely-pathogenic';
 reconcileCanRiskLabTest(f,p,'BRCA2','T:P',true);
 assert.deepEqual({...p,canriskLabMapping:undefined},{...original,canriskLabMapping:undefined});
 assert.equal(validateFamilies([f]),null);
 const {file,disclosures}=reviewCanRiskCalculation(f);
 assert.match(readCanRiskFile(file)[0].people[0].variant,/BRCA2 T:P/);
 assert.ok(disclosures.some(text=>text.includes('BRCA2 T:P')));
 assert.doesNotMatch(file,/fictional-ref|variant-1/);
 p.labRef='second fictional ref';
 assert.equal(validateFamilies([f]),null);
 assert.throws(()=>currentCanRiskInput(f),/laboratory evidence changed/);
 assert.throws(()=>reviewCanRiskCalculation(f),/laboratory evidence changed/);
 p.variantClass='negative';
 assert.throws(()=>reconcileCanRiskLabTest(f,p,'BRCA2','T:P',true),/must agree/);
 reconcileCanRiskLabTest(f,p,'BRCA2','T:N',true);
 assert.match(readCanRiskFile(currentCanRiskInput(f))[0].people[0].variant,/BRCA2 T:N/);
 p.canriskLabMapping.evidence='{}';assert.match(validateFamilies([f]),/invalid laboratory model mapping/);
});

test('an imported lab mapping updates only the selected gene in the model file',()=>{
 const {reconcileCanRiskLabTest}=require('../public/canrisk-file');
 const [f]=readCanRiskFile(example());
 const p=f.people.find(q=>q.id==='m'),before=f.canrisk.original;
 p.variant='Lab reviewed HOXB13 p.Gly84Glu';p.variantClass='pathogenic';p.labRef='fictional-G';
 assert.throws(()=>reconcileCanRiskLabTest(f,p,'HOXB13','S:P',true),/must agree/);
 reconcileCanRiskLabTest(f,p,'HOXB13','T:HET',true);
 const after=readCanRiskFile(currentCanRiskInput(f))[0].people.find(q=>q.id==='m');
 assert.match(after.variant,/BRCA1 S:P/);
 assert.match(after.variant,/HOXB13 T:HET/);
 assert.equal(f.canrisk.original,before);
 assert.equal(p.variant,'Lab reviewed HOXB13 p.Gly84Glu');
});

test('the calculation file applies the schema for each version and rejects ambiguous risk factors',()=>{
 const {calculationPedigree}=require('../public/canrisk-file');
 for(const version of [1,2,3,4]){
  const file=example(version);
  assert.doesNotThrow(()=>calculationPedigree(file.replace('IndivID','individ')));
  assert.throws(()=>calculationPedigree(file.replace('##BMI=22','##BMI=22\n##bmi=25')),/duplicate BMI/);
 }
 assert.throws(()=>calculationPedigree(example(3).replace('##BMI=22','##PRS_PC=alpha=0.4, zscore=1')),/risk factor/);
 assert.throws(()=>calculationPedigree(example(2).replace('##CanRisk 2','##CanRisk 1')),/v1 model columns/);
});

test('calculation and file export agree on primary, contralateral and alias diagnoses',()=>{
 const {reviewCanRiskCalculation}=require('../public/canrisk-file');
 const diagnosis=(site,age)=>({site,age,ref:'',source:'Family reported'});
 const p={id:'n',name:'Native',sex:'F',age:69,living:true,variant:'',parents:[],
  diagnoses:[diagnosis('Contralateral breast cancer',null),diagnosis('Breast',35),diagnosis('Ovary',45),diagnosis('Pancreas cancer',59)]};
 const f={name:'Fixture',code:'F',index:p.id,people:[p]};
 const {file,disclosures,excludedDiagnoses}=reviewCanRiskCalculation(f);
 assert.deepEqual(excludedDiagnoses,[]);
 assert.match(disclosures.join(' '),/missing values for Native/);
 for(const input of [file,currentCanRiskInput(f)]){
  const [parsed]=readCanRiskFile(input),values=parsed.people[0].canriskValues;
  assert.deepEqual(Object.fromEntries(['BC1','BC2','OC','PAN'].map(key=>[key,values[parsed.canrisk.columns.indexOf(key)]])),
   {BC1:'35',BC2:'AU',OC:'45',PAN:'59'});
 }
 p.diagnoses.push(diagnosis('Breast',41));
 assert.throws(()=>reviewCanRiskCalculation(f),/laterality or repeated diagnoses/);
});

test('ethnicity calculations send only standard Cambridge categories and keep the imported source',()=>{
 const {reviewCanRiskCalculation,calculationPedigree,updateCanRiskFactor}=require('../public/canrisk-file');
 const input=example().replace('##BMI','##Ethnicity=White;Mary Example\n##BMI');
 const [family]=readCanRiskFile(input);
 const reject=err=>/standard category/.test(err.message)&&!/Mary Example/.test(err.message);
 assert.throws(()=>reviewCanRiskCalculation(family),reject);
 assert.throws(()=>calculationPedigree(input),reject);
 assert.throws(()=>updateCanRiskFactor([],'Ethnicity','White;Mary Example'),reject);
 for(const [selection,expected] of [
  ['white;irish','White;Irish'],['Black or Black British;African','Black or Black British;African'],
  ['Other ethnic group;Any other ethnic group, please describe','Other ethnic group;Any other ethnic group, please describe'],
  ['Unknown','Unknown'],['NA','NA'],['','']
 ]){
  family.canrisk.headers=updateCanRiskFactor(family.canrisk.headers,'Ethnicity',selection);
  const {file}=reviewCanRiskCalculation(family);
  assert.ok(!file.includes('Mary Example'));
  assert.deepEqual(file.split('\n').filter(line=>line.startsWith('##Ethnicity=')),expected?['##Ethnicity='+expected]:[]);
  assert.equal(family.canrisk.original,input);
 }
});
