'use strict';

// Authored inputs for the fictional cases distributed with openAllele. Keep the
// encounter year fixed so that reopening an unchanged case reproduces its input.
function demoCalculationInputs(input){
 const family=structuredClone(input),disclosures=[],geneTests=new Map(),unaffected=[];
 const result={family,disclosures,geneTests,unaffected};
 if(input.canrisk?.original)return result;
 const seeds=typeof module==='undefined'?examples():require('./model').examples();
 const seed=seeds.find(f=>f.code===input.code&&f.name===input.name&&f.demoId===input.demoId);
 if(!seed)return result;
 const source=new Map(seed.people.map(p=>[p.id,p]));
 const people=new Map(family.people.map(p=>[p.id,p]));
 // Custom trees may use arbitrary family and person identifiers. Require the
 // named members of the distributed case before applying any demo supplement.
 if(!seed.people.every(p=>people.get(p.id)?.name===p.name&&people.get(p.id)?.sex===p.sex))return result;

 // These are fictional laboratory test methods for the named seed reports.
 // A carrier classification from another report never implies a test method.
 const tests={
  'DEMO-G17':{gene:'BRCA1',code:'S:P'},'DEMO-G41':{gene:'BRCA1',code:'S:P'},
  'DEMO-W01':{gene:'BRCA2',code:'S:P'},'DEMO-W02':{gene:'BRCA2',code:'T:P'},
  'DEMO-W03':{gene:'BRCA2',code:'T:N'}
 };
 // The three deceased people are assigned explicit fictional birth years.
 const deceasedBirths={mabli:1932,irene:1930,aled:1958};
 const years=[];
 for(const p of family.people){
  const original=source.get(p.id);
  if(!original)continue;
  if(p.age===original.age&&p.living===original.living&&!Object.hasOwn(p.canriskEdits||{},'Yob')){
   const yob=original.living?2026-original.age:deceasedBirths[p.id];
   if(yob){
    p.canriskEdits={...p.canriskEdits,Yob:String(yob)};
    years.push(p.name+' '+yob);
   }
  }
  const test=tests[original.labRef];
  if(test&&['variant','variantClass','labRef','familialKey','dominant'].every(key=>p[key]===original[key])&&
    !Object.hasOwn(p.canriskEdits||{},test.gene))geneTests.set(p.id,test);
  if(!original.historyStatus&&!p.historyStatus&&!original.diagnoses.length&&!p.diagnoses.length&&
    p.age===original.age&&p.living===original.living&&JSON.stringify(p.parents)===JSON.stringify(original.parents)&&
    p.variant===original.variant&&p.labRef===original.labRef&&p.variantClass===original.variantClass&&
    !Object.keys(p.canriskEdits||{}).some(k=>k!=='Yob'))unaffected.push(p.id);
 }
 if(years.length)disclosures.push('Fictional years of birth used for this demo calculation: '+years.join(', ')+'.');

 // Each group specifies a shared co-parent for exactly the seed siblings
 // listed. Never assume a newly added sibling shares that parent.
 const groups={
  griffiths:[['gwen',['bethan']],['nia',['ioan']],['lowri',['sian']]],
  wynne:[['agnes',['tomas','delyth','idris']],['tomas',['rhiannon']],['delyth',['osian']],['idris',['cerys']],['rhiannon',['mari']]]
 };
 for(const [knownId,group] of groups[seed.demoId]||[]){
  const children=group.map(id=>people.get(id)).filter(p=>p.parents.length===1&&p.parents[0]===knownId);
  if(!children.length)continue;
  const known=people.get(knownId);
  let id='demoParent_'+knownId;
  while(people.has(id))id+='_';
  const parent={id,name:'Unspecified co-parent',sex:known.sex==='F'?'M':'F',age:null,living:true,parents:[],diagnoses:[],variant:'',risk:null,historyStatus:'unknown',demoModelParent:true};
  family.people.push(parent);people.set(id,parent);
  for(const child of children)child.parents.push(id);
  disclosures.push('Fictional co-parent linked to '+children.map(p=>p.name).join(', ')+' for this calculation. Age, birth year and health history are unspecified.');
 }
 return result;
}
if(typeof module!=='undefined')module.exports={demoCalculationInputs};
