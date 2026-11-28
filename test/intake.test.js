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

const {draftHistory}=require('../public/history-draft');
const draft=(f,note)=>draftHistory(f,'p',note,{...api,parseHistory}).family;
test('conversational intake builds relationships, captures explicit cancer, keeps rough ages and possible cancer in source',()=>{
 const f=draft(family(),'As far as I know, my mum Jane had breast cancer in her early 40s. Dad John may have had bowel cancer. My maternal aunt Lynn was diagnosed with ovarian cancer at 52.');
 const mum=f.people.find(p=>p.name==='Jane'),dad=f.people.find(p=>p.name==='John'),aunt=f.people.find(p=>p.name==='Lynn');
 assert.equal(mum.diagnoses[0].age,null);assert.equal(mum.diagnoses[0].site,'Breast');assert.equal(dad.diagnoses.length,0);assert.equal(aunt.diagnoses[0].age,52);
 assert(f.people[0].parents.includes(mum.id)&&f.people[0].parents.includes(dad.id));assert(mum.parents.some(id=>aunt.parents.includes(id)));assert.equal(validateFamilies([f]),null);
 assert(f.historyDrafts[0].pending.some(x=>x.person===dad.id));assert.deepEqual(draft(f,f.historyDrafts[0].text),f);
});
test('shorthand, counts and unplaced relatives survive a single draft',()=>{
 const f=draft(family(),'I have two sisters and a brother. MGM: ovarian ca @56. Aunt Ruth had melanoma. Dad died of prostate cancer at 78.');
 assert.equal(f.people.filter(q=>q.name==='sister').length,2);assert.equal(f.people.filter(q=>q.name==='brother').length,1);
 const aunt=f.people.find(q=>q.name==='Ruth');assert.equal(aunt.draftRelation,'aunt');assert.deepEqual(aunt.parents,[]);
 const dad=f.people.find(q=>f.people[0].parents.includes(q.id)&&q.sex==='M');assert.equal(dad.living,false);assert.equal(dad.diagnoses[0].age,null);
 assert(f.people.some(p=>p.diagnoses.some(d=>d.site==='Ovarian'&&d.age===56)));assert.equal(validateFamilies([f]),null);
});
test('a note without a resolvable relationship still produces a saved draft',()=>{
 const original=family(),text='Several cancers reported on one side; details unavailable.';
 const f=draft(original,text);assert.equal(f.people.length,1);assert.equal(f.historyDrafts[0].text,text);assert(f.historyDrafts[0].pending.length);assert.equal(original.historyDrafts,undefined);
});
test('family references follow an explicit possessor, and negated relatives do not become people',()=>{
 const f=draft(family(),"My mum Jane had breast cancer at 42. Her sister Ruth had ovarian cancer at 51. There is no brother. I have two daughters.");
 const mother=f.people.find(p=>p.name==='Jane'),aunt=f.people.find(p=>p.name==='Ruth');
 assert(mother.parents.some(x=>aunt.parents.includes(x)));assert(!f.people.some(p=>p.name==='brother'));
 assert.equal(f.people.filter(p=>p.name==='daughter').length,2);
});
test('one uncertain diagnosis does not discard an explicit separate primary',()=>{
 const f=draft(family(),'My mother had breast cancer at 42 and possibly ovarian cancer.');
 const p=f.people.find(q=>f.people[0].parents.includes(q.id));
 assert.deepEqual(p.diagnoses.map(d=>[d.site,d.age]),[['Breast',42]]);assert(f.historyDrafts[0].pending.length);
});
test('each manual child links only to the selected parent, including when another co-parent exists',()=>{
 const f=family(),p=f.people[0];api.addRelative(f,p,'daughter','Anna');
 const other={...structuredClone(p),id:'other',name:'Other parent'};f.people.push(other);f.people[1].parents.push(other.id);
 for(const rel of ['daughter','son','child']){
  const count=f.people.length,q=api.addRelative(f,p,rel,'');
  assert.equal(f.people.length,count+1);assert.deepEqual(q.parents,['p']);
 }
 assert.equal(api.matches(f,p,{rel:'child'}).length,4);assert.equal(validateFamilies([f]),null);
});
test('free text attaches unsexed children, excludes partners and omits unidentified parents',()=>{
 const f=draft(family(),'I have two children. Their father is unknown. My partner Alex lives with us.');
 assert.equal(f.people.length,3);
 for(const p of f.people.slice(1)){assert.equal(p.sex,'U');assert.deepEqual(p.parents,['p'])}
 assert.equal(draft(family(),"My partner Sam has a daughter.").people.length,1);
 const g=draft(family(),'My sister Kate has two children.');
 const kate=g.people.find(q=>q.name==='Kate');
 assert.equal(g.people.filter(q=>q.parents.length===1&&q.parents[0]===kate.id).length,2);
});
test('a jointly described child is linked to the reporting parent only',()=>{
 const f=draft(family(),'My partner and I have a daughter named Ava.');
 assert.equal(f.people.length,2);assert.equal(f.people[1].name,'Ava');assert.deepEqual(f.people[1].parents,['p']);
});
