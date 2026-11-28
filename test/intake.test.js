const {test}=require('node:test'),assert=require('node:assert/strict');
const api=require('../public/model');
const {parseHistory,applyHistory,modelHistory}=require('../public/intake');
const {validateFamilies}=require('../lib/validate');
const family=()=>({code:'TEST',name:'Demo',index:'p',people:[{id:'p',name:'Index',sex:'F',age:43,living:true,parents:[],diagnoses:[],variant:''}]});
const apply=(f,text)=>applyHistory(f,'p',parseHistory(text).map(row=>({row,target:'new'})),api);
test('free text builds a family atomically across clauses and retains both primaries',()=>{
 const f=family(),result=apply(f,"My mum’s dad had prostate cancer at 70. Mum had breast cancer at 43 and ovarian cancer at 55; my sister is unaffected.");
 assert.equal(validateFamilies([result.family]),null);assert.equal(result.family.people.length,4);
 const mom=result.family.people.find(q=>q.diagnoses.length===2);
 assert.deepEqual(mom.diagnoses.map(d=>[d.site,d.age,d.source]),[['Breast',43,'Family reported'],['Ovarian',55,'Family reported']]);
 assert.equal(result.family.people.find(q=>mom.parents.includes(q.id)).diagnoses[0].age,70);assert.equal(f.people.length,1);
});
test('sensitive qualifiers, vague branches, death age and uncertain ages stay for review',()=>{
 for(const statement of ['My mother died of breast cancer at 63','Mother had no breast cancer','My aunt had breast cancer at 42','Mum had possible breast cancer','My mother had breast cancer in her 40s','Her sister had ovarian cancer at 42','My half sister had breast cancer','Brother had metastatic prostate cancer','Mother had breast cancer at 123','Mum had breast cancer and possibly ovarian cancer'])assert.equal(parseHistory(statement)[0].rel,undefined,statement);
});
test('common shorthand, self, named relatives and comma separated people',()=>{
 const r=parseHistory('FHx: Mum: breast ca @42, dad had prostate cancer aged 65; maternal aunt Ruth had melanoma. I had thyroid cancer.');
 assert.deepEqual(r.map(x=>[x.rel,x.site,x.age]),[['mother','Breast',42],['father','Prostate',65],['maternal aunt','Melanoma',null],['self','Thyroid',null]]);
 assert.equal(r[2].name,'Ruth');
});
test('reimport deduplicates, contradictory findings and impossible ages leave original untouched',()=>{
 const f=family(),self=parseHistory('I had breast cancer at 40')[0],items=[{row:self,target:'p'}];
 const r=applyHistory(f,'p',items,api);assert.equal(applyHistory(r.family,'p',items,api).changes,0);
 for(const extra of ['I have no cancer','I had ovarian cancer at 50'])assert.throws(()=>applyHistory(f,'p',[...items,{row:parseHistory(extra)[0],target:'p'}],api));
 assert.throws(()=>apply(f,'My sister is unaffected. My mother had breast cancer at 150'));assert.equal(f.people.length,1);
});
test('LLM suggestions validate evidence and always dispose the model session',async()=>{
 let closed=0;
 const fake=v=>({create:async()=>({prompt:async()=>JSON.stringify(v),destroy(){closed++}})});
 const raw='Mother reported a diagnosis of breast cancer aged 42';
 const valid={rel:'mother',site:'breast',name:'',age:42};
 assert.equal((await modelHistory(raw,fake(valid))).site,'breast');
 for(const change of [{age:99},{site:'ovarian'},{name:'Helen'},{rel:'other'}])assert.equal(await modelHistory(raw,fake({...valid,...change})),null);
 assert.equal(closed,5);
});
