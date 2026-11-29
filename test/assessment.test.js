const test=require('node:test');
const assert=require('node:assert/strict');
const {examples,routes,review,cancerSite}=require('../public/model');
const {validateFamilies}=require('../lib/validate');
const {assess}=require('../lib/assessment');
const find=(f,id)=>f.people.find(p=>p.id===id);
const has=(f,id,fragment)=>routes(f,find(f,id)).some(x=>(x.code+' '+x.reason).includes(fragment));

test('all demo pedigrees validate; evidence snapshots are deterministic across JSON key order',()=>{
 const fs=examples();assert.equal(validateFamilies(fs),null);
 const first=assess(fs,4);const other=fs.map(f=>Object.fromEntries(Object.entries(f).reverse()));
 assert.deepEqual(assess(other,4),first);
 assert.equal(first.families[2].people.length,18);fs[0].people[0].age--;assert.notEqual(assess(fs,4).inputHash,first.inputHash);
});
for(const [title,mutate] of [
 ['duplicate identifiers',f=>f.people[0].id=f.people[1].id],
 ['missing parent',f=>find(f,'s').parents=['absent']],
 ['ancestry cycle',f=>find(f,'g').parents=['s']],
 ['repeated parent',f=>find(f,'s').parents=['m','m']],
 ['missing index',f=>f.index='missing'],
 ['diagnosis after death or present age',f=>find(f,'m').diagnoses[0].age=100],
 ['unreferenced registry claim',f=>find(f,'a').diagnoses[0].source='Registry record'],
 ['unsupported numeric risk',f=>find(f,'s').risk='invalid'],
 ['contradictory personal history',f=>find(f,'m').historyStatus='unaffected'],
 ['variant classification without lab evidence',f=>find(f,'m').labRef='']
])test('workspace rejects '+title,()=>{const f=examples()[0];mutate(f);assert.ok(validateFamilies([f]))});
test('predictive review distinguishes reviewed unaffected adults, unknown histories, minors and co-parents',()=>{
 const [f]=examples();assert(has(f,'s','R242'));assert(!has(f,'f','R242'));
 const p=find(f,'s');p.age=17;assert(!has(f,'s','R242'));p.age=18;assert(has(f,'s','R242'));delete p.historyStatus;assert(!has(f,'s','R242'));
});
for(const classification of ['negative','uncertain','unreviewed',undefined])test('no cascade flag for '+classification,()=>{
 const [f]=examples();find(f,'m').variantClass=classification;assert(!has(f,'s','R242'));assert(review(f,find(f,'m')).some(x=>x.includes('classification')));
});
test('verified result in a related adult with personal result triggers reconciliation',()=>{
 const [f]=examples();find(f,'s').variant='previous targeted test';assert(has(f,'s','Reconcile laboratory'));assert(!has(f,'s','R242'));
});
test('R208 distinguishes cutoff, pathology and reported-only receptor status',()=>{
 const [f]=examples(),p=find(f,'m'),d=p.diagnoses[0];d.site=' Breast Cancer ';d.age=59;d.tripleNegative=true;
 assert(has(f,'m','triple-negative breast cancer before 60'));d.age=60;assert(!has(f,'m','triple-negative breast cancer before 60'));
 d.age=59;d.source='Family reported';assert(!has(f,'m','triple-negative breast cancer before 60'));
 d.age=39;assert(has(f,'m','breast cancer before 40'));d.age=40;assert(!has(f,'m','breast cancer before 40'));
});
test('R211 counts distinct affected full siblings and separates age 49 from 50',()=>{
 const f=examples()[2],c=find(f,'carys'),s=find(f,'lowri'),b=find(f,'rhys');
 const dx=age=>({site:'Colon cancer',age,source:'Family reported',ref:''});
 c.diagnoses=[dx(50)];s.diagnoses=[dx(49)];b.diagnoses=[dx(55)];
 assert(has(f,'carys','at least two siblings'));s.diagnoses[0].age=50;assert(!has(f,'carys','at least two siblings'));
 s.diagnoses=[dx(47),dx(48)];b.parents=['elin'];assert(!has(f,'carys','at least two siblings'));
});
test('R211 early onset threshold handles unknown and exact boundary; ambiguous sites remain unresolved',()=>{
 const f=examples()[1],d=find(f,'e').diagnoses[0];d.age=39;assert(has(f,'e','R211'));d.age=40;assert(!has(f,'e','R211'));
 d.age=null;assert(!has(f,'e','R211'));d.site='possible ovarian';assert(!has(f,'e','R207'));
 assert.equal(cancerSite('Bowel cancer'),'bowel');
});
test('a confirmed negative blocks the matching dominant variant through that parent only',()=>{
 const f=examples()[2],c=find(f,'carys'),e=find(f,'elin'),child=find(f,'ffion');
 child.historyStatus='unaffected';e.familialKey='DEMO-V1';assert(has(f,'ffion','R242'));
 Object.assign(c,{variant:'Targeted test negative',variantClass:'negative',labRef:'DEMO-N1',familialKey:'OTHER'});
 assert(has(f,'ffion','R242'));c.familialKey='DEMO-V1';assert(!has(f,'ffion','R242'));
 assert(has(f,'rhys','Clarify predictive'));c.labRef='';assert(has(f,'ffion','R242'));
});
test('narrative import leaves mismatched or ambiguous named relatives for explicit selection',()=>{
 const {suggestedMatch}=require('../public/model');
 const q={id:'m',name:'Helen'};
 assert.equal(suggestedMatch([q],{name:'Jo',rel:'mother'}),'skip');
 assert.equal(suggestedMatch([q,{...q,id:'m2'}],{name:'Helen',rel:'sister'}),'skip');
 assert.equal(suggestedMatch([q],{name:'',rel:'mother'}),'m');
});
test('R367 age and biological family criteria use unique relatives, excluding co-parents',()=>{
 const f=examples()[2],p=find(f,'carys');delete p.historyStatus;
 p.age=75;p.diagnoses=[{site:'Pancreatic',age:65,source:'Family reported',ref:''}];
 assert(has(f,'carys','qualifying associated cancers in'));p.diagnoses[0].age=70;assert(!has(f,'carys','qualifying associated cancers in'));
 p.diagnoses[0].age=65;for(const q of f.people)if(q!==p)q.diagnoses=[];
 const partner=find(f,'owain');partner.diagnoses=[{site:'Pancreatic',age:49}];assert(!has(f,'carys','early pancreatic cancer in'));
 find(f,'elin').diagnoses=[{site:'Pancreatic',age:49}];assert(has(f,'carys','early pancreatic cancer in Elin'));
});
test('R430 age cutoff and family-dependent R208 review',()=>{
 const f=examples()[0],p=find(f,'f');p.diagnoses=[{site:'Prostate',age:49,source:'Family reported',ref:''}];
 assert(has(f,'f','diagnosis before 50'));assert(!has(f,'f','R208'));
 p.diagnoses[0].age=50;assert(!has(f,'f','diagnosis before 50'));
});

test('assessment suggests specific evidence checks, nearest relatives first',()=>{
 const f=examples()[2],p=find(f,'carys');
 for(const person of f.people)person.diagnoses=[];
 const report=(site,age)=>({site,age,source:'Family reported',ref:''});
 const setHistory=(id,...diagnoses)=>{
  const person=find(f,id);delete person.historyStatus;person.diagnoses=diagnoses;
 };
 setHistory(p.id,report('Breast cancer',null),report('Breast cancer',null),
  {site:'Melanoma',age:null,source:'Pathology report',ref:'P-123'});
 setHistory('elin',report('Breast',41));
 setHistory('lowri',report('Ovarian',null));
 setHistory('owain',report('Prostate',null));
 const distant=f.people.find(q=>q.parents.includes('lowri'));
 assert.ok(distant);
 setHistory(distant.id,report('Melanoma',null));
 const checks=assess([f],1).families[0].people.find(q=>q.id===p.id).checks;
 assert.equal(checks.filter(s=>s.includes('Breast cancer')).length,1);
 assert.ok(checks.some(s=>s.includes('Melanoma')&&s.includes('P-123')));
 const family=checks.filter(s=>s.startsWith('Review the family history reported for'));
 assert.equal(family.length,3);
 assert.ok(family[0].includes('Lowri — Ovarian (age at diagnosis unknown)'));
 assert.ok(family[1].includes('Elin — Breast at age 41'));
 assert.ok(family[2].includes(distant.name));
 f.people.reverse();
 assert.deepEqual(review(f,p),checks);
});
