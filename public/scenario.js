// Compare the same testing rules against two versions of a fictional family.
function compareTesting(recorded, hypothetical) {
 const differences = [];
 const recordedContext=pedigreeContext(recorded),trialContext=pedigreeContext(hypothetical);
 for (const person of recorded.people) {
  const counterpart = hypothetical.people.find(member => member.id === person.id);
  const before = routes(recorded, person, recordedContext);
  const after = routes(hypothetical, counterpart, trialContext);
  const uniqueTo = (left, right) => left.filter(item =>
   !right.some(other => other.code === item.code && other.reason === item.reason)
  );
  const removed = uniqueTo(before, after);
  const added = uniqueTo(after, before);
  if (removed.length || added.length) differences.push({person, removed, added});
 }
 return differences;
}

function openScenario() {
 const family = fam();
 const records = [];
 for (const person of family.people) {
  person.diagnoses.forEach((dx, index) => records.push({
   person, index, label: person.name+' · '+dx.site+' · '+(dx.age===null?'age unknown':'age '+dx.age)
  }));
  if (person.variant) records.push({person, label:person.name+' · familial variant'});
 }
 if (!records.length) return;
 const evidence = $('scenarioEvidence');
 const action = $('scenarioAction');
 const age = $('scenarioAge');
 const status = $('scenarioStatus');
 const result = $('scenarioDiff');
 const current = () => records[Number(evidence.value)];
 const selected = records.findIndex(record => record.person.id===id);
 evidence.innerHTML = opts(records.map((r,i)=>[String(i),r.label]),String(Math.max(0,selected)));

 const kept=new Map();
 function draft(){
  const record=current();
  if(action.value==='none')return null;
  if(action.value==='age'){
   if(age.value===''||!age.validity.valid||age.valueAsNumber===record.person.diagnoses[record.index].age)return null;
  }
  return {record,kind:action.value,age:action.value==='age'?age.valueAsNumber:null};
 }
 function label(change){
  const description={age:'use age '+change.age,unknown:'age unknown',exclude:'exclude diagnosis',variant:'set report aside'};
  return change.record.label+' — '+description[change.kind];
 }
 function refresh(){
  $('scenarioAgeWrap').hidden=action.value!=='age';
  const candidate=draft();
  const key=Number(evidence.value);
  const prior=kept.get(key);
  const isKept=candidate&&prior&&candidate.kind===prior.kind&&candidate.age===prior.age;
  $('keepChange').disabled=!candidate||isKept;
  $('keepChange').textContent=prior?'Update kept change':'Keep this change';
  const invalid=action.value==='age'&&(age.value===''||!age.validity.valid);
  $('draftHint').textContent=invalid?'Enter a whole age between 0 and '+age.max+'. Showing kept changes only.':
   candidate&&!isKept?'Preview includes this change.':isKept?'Included in your scenario.':action.value==='none'?'Choose an assumption to preview it.':'Choose a different age to preview a change.';
  const effective=new Map(kept);
  if(candidate)effective.set(key,candidate);
  const shelf=$('keptChanges');
  shelf.innerHTML=kept.size?'<h3>Kept changes ('+kept.size+')</h3><ul>'+Array.from(kept,([k,v])=>
   '<li><span>'+esc(label(v))+'</span><button type="button" data-remove="'+k+'" aria-label="Remove '+esc(label(v))+'">Remove</button></li>').join('')+'</ul>':'';
  shelf.querySelectorAll('[data-remove]').forEach(btn=>btn.onclick=()=>{
   const k=Number(btn.dataset.remove);kept.delete(k);
   if(k===key){selectRecord();action.value='none'}
   refresh();
  });
  const trial=structuredClone(family);
  // Apply by original diagnosis index; filter exclusions after all edits.
  for(const {record,kind,age:possibleAge} of effective.values()){
   const target=trial.people.find(p=>p.id===record.person.id);
   if(kind==='variant'){target.variant='';target.dominant=false}
   else if(kind==='exclude')target.diagnoses[record.index]=null;
   else target.diagnoses[record.index].age=kind==='unknown'?null:possibleAge;
  }
  for(const person of trial.people)person.diagnoses=person.diagnoses.filter(Boolean);
  const diff=compareTesting(family,trial);
  result.replaceChildren();
  const metrics=$('scenarioMetrics');
  metrics.replaceChildren();
  if(!effective.size){status.textContent='Choose an assumption to calculate its impact.';return}
  status.textContent=diff.length+' of '+family.people.length+' people would have a different testing review.';
  const codes=rows=>new Set(rows.flatMap(r=>r.code.match(/\bR\d+\b/g)||[]));
  let addedFlags=0,removedFlags=0;
  for(const {person} of diff){
   const before=codes(routes(family,person));
   const after=codes(routes(trial,trial.people.find(q=>q.id===person.id)));
   addedFlags+=[...after].filter(code=>!before.has(code)).length;
   removedFlags+=[...before].filter(code=>!after.has(code)).length;
  }
  metrics.innerHTML=[[effective.size,'Assumptions'],[addedFlags,'Testing flags added'],[removedFlags,'Testing flags removed']].map(([n,title])=>
   '<div><strong>'+n+'</strong>'+title+'</div>').join('');
  result.innerHTML=diff.map(({person,removed,added},i)=>{
   const display=(title,items)=>'<h3 class="scenario-key">'+title+'</h3>'+items.map(r=>
    '<strong>'+esc(r.code)+'</strong><p>'+esc(r.reason)+'</p>').join('');
   return '<details class="scenario-person" '+(i===0?'open':'')+'><summary>'+esc(person.name)+'</summary>'+
    (removed.length?display('Recorded history',removed):'')+(added.length?display('In this scenario',added):'')+'</details>';
  }).join('');
 }
 function selectRecord() {
  const {person,index}=current();
  const dx=person.diagnoses[index];
  if(dx){
   const choices=[['none','Select an assumption'],['age','Change age at diagnosis']];
   if(dx.age!==null)choices.push(['unknown','Treat age as unknown']);
   choices.push(['exclude','Leave this diagnosis out']);
   action.innerHTML=opts(choices,'age');
   age.max=String(person.age??120);
   age.value=dx.age??'';
  }else{
   action.innerHTML=opts([['none','Select an assumption'],['variant','Set aside this familial variant report']],'variant');
  }
  const existing=kept.get(Number(evidence.value));
  if(existing){action.value=existing.kind;if(existing.kind==='age')age.value=String(existing.age)}
  refresh();
 }
 evidence.onchange=selectRecord;action.onchange=refresh;age.oninput=refresh;
 const exampleIndex=records.findIndex(({person,index})=>family.demoId==='griffiths'&&person.id==='elin'&&
  person.name==='Elin'&&person.diagnoses[index]?.site==='Breast'&&person.diagnoses[index].age===38&&person.age>=48);
 const example=$('scenarioExample');
 example.hidden=exampleIndex<0;
 $('keepChange').onclick=()=>{const change=draft();if(change){kept.set(Number(evidence.value),change);refresh()}};
 example.onclick=()=>{evidence.value=String(exampleIndex);selectRecord();age.value='48';refresh()};
 selectRecord();
 $('scenario').showModal();
}
$('whatIf').onclick=openScenario;
$('endScenario').onclick=()=>$('scenario').close();
