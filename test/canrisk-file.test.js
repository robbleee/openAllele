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
