const test=require('node:test');
const assert=require('node:assert/strict');
const {examples,relativesOf}=require('../public/model');

test('relationships follow the selected person through both branches and back',()=>{
 const f=examples().find(f=>f.demoId==='griffiths');
 const labels=id=>Object.fromEntries(relativesOf(f,f.people.find(q=>q.id===id)).map(r=>[r.person.id,r.relation]));
 const carys=labels('carys');
 assert.equal(carys.carys,undefined);
 assert.equal(carys.gwen,'Maternal aunt');
 assert.equal(carys.aled,'Maternal uncle');
 assert.equal(carys.nia,'Paternal aunt');
 assert.equal(carys.bethan,'Maternal cousin');
 assert.equal(carys.owain,'Co-parent');
 assert.equal(labels('gwen').carys,'Niece');
 assert.equal(labels('elin').ffion,'Granddaughter');
 assert.equal(labels('ffion').mabli,'Great-grandmother');
});

test('explicit fraternal twin pairs persist, share parent changes and stay out of the CanRisk file',()=>{
 const {setFraternalTwin,addRelative}=require('../public/model');
 const {validateFamilies}=require('../lib/validate');
 const {setCanRiskIndividualField,reviewCanRiskCalculation,readCanRiskFile}=require('../public/canrisk-file');
 const person=(id,sex)=>({id,name:id,sex,age:38,parents:[],living:true,diagnoses:[],variant:'',historyStatus:'unaffected',canriskEdits:{Yob:'1988'}});
 const f={code:'F1',name:'Test',index:'Alex',people:[person('Alex','F'),person('Sam','M'),person('Robin','M')]};
 const [alex,sam,robin]=f.people;
 setFraternalTwin(f,alex,sam.id);
 assert.equal(validateFamilies([JSON.parse(JSON.stringify(f))]),null);
 assert.equal(relativesOf(f,alex).find(row=>row.person.id===sam.id).relation,'Fraternal twin brother');
 assert.throws(()=>setFraternalTwin(f,robin,sam.id),/already/);
 assert.throws(()=>setFraternalTwin(f,alex,alex.id),/different people/);
 assert.throws(()=>setCanRiskIndividualField(f,sam,'MZtwin','1'),/fraternal/);
 assert.throws(()=>setCanRiskIndividualField(f,sam,'Yob','1990'),/year of birth/);
 for(const role of ['mother','father']){
  const q=addRelative(f,alex,role,role);q.historyStatus='unaffected';q.age=68;q.canriskEdits={Yob:'1958'};
 }
 assert.deepEqual(alex.parents,sam.parents);
 assert.throws(()=>setFraternalTwin(f,alex,robin.id),/same recorded parents/);
 assert.deepEqual(f.fraternalTwinPairs,[['Alex','Sam']]);
 const reviewed=reviewCanRiskCalculation(f),[sent]=readCanRiskFile(reviewed.file);
 assert.ok(reviewed.disclosures.some(text=>text.includes('Fraternal twin relationships stay in openAllele')));
 assert.deepEqual(sent.people[0].parents,sent.people[1].parents);
 assert.ok(sent.people.every(p=>p.canriskTwin==='0'));
 const invalid=structuredClone(f);invalid.people[1].parents=[];
 assert.match(validateFamilies([invalid]),/same recorded parents/);
 const conflicting=structuredClone(f);conflicting.people[1].canriskEdits.MZtwin='1';
 assert.match(validateFamilies([conflicting]),/identical twin group/);
 for(const pairs of [[['Alex','Alex']],[['Alex','missing']],[['Alex','Sam'],['Sam','Robin']]])assert.ok(validateFamilies([{...f,fraternalTwinPairs:pairs}]));
 setFraternalTwin(f,alex,'');assert.equal(f.fraternalTwinPairs,undefined);
 assert.deepEqual(alex.parents,sam.parents);
});
