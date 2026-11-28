// Compare the same testing rules against two versions of a fictional family.
function compareTesting(recorded, hypothetical) {
 const differences = [];
 for (const person of recorded.people) {
  const counterpart = hypothetical.people.find(member => member.id === person.id);
  const before = routes(recorded, person);
  const after = routes(hypothetical, counterpart);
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

 function refresh() {
  const {person, index} = current();
  const trial = structuredClone(family);
  const target = trial.people.find(member => member.id===person.id);
  const changingAge = action.value==='age';
  $('scenarioAgeWrap').hidden = !changingAge;
  result.replaceChildren();
  if (changingAge) {
   if (age.value==='' || !age.validity.valid) {
    status.textContent='Enter a whole age between 0 and '+age.max+'.';
    return;
   }
   if (age.valueAsNumber===person.diagnoses[index].age) {
    status.textContent='Choose a different age to compare the reviews.';return;
   }
   target.diagnoses[index].age=age.valueAsNumber;
  } else if (action.value==='unknown') {
   target.diagnoses[index].age=null;
  } else if (action.value==='exclude') {
   target.diagnoses.splice(index,1);
  } else {
   target.variant='';target.dominant=false;
  }
  const diff=compareTesting(family,trial);
  status.textContent=diff.length+' of '+family.people.length+' people would have a different testing review.';
  if (!diff.length) return;
  result.innerHTML=diff.map(({person,removed,added},i)=>{
   const display=(title,items)=>'<h3 class="scenario-key">'+title+'</h3>'+items.map(r=>
    '<strong>'+esc(r.code)+'</strong><p>'+esc(r.reason)+'</p>').join('');
   return '<details class="scenario-person" '+(i===0?'open':'')+'><summary>'+esc(person.name)+'</summary>'+
    (removed.length?display('Recorded history',removed):'')+(added.length?display('Under this assumption',added):'')+'</details>';
  }).join('');
 }
 function selectRecord() {
  const {person,index}=current();
  const dx=person.diagnoses[index];
  if(dx){
   const choices=[['age','Change age at diagnosis']];
   if(dx.age!==null)choices.push(['unknown','Treat age as unknown']);
   choices.push(['exclude','Leave this diagnosis out']);
   action.innerHTML=opts(choices,'age');
   age.max=String(person.age??120);
   age.value=dx.age??'';
  }else{
   action.innerHTML=opts([['variant','Set aside this familial variant report']],'variant');
  }
  refresh();
 }
 evidence.onchange=selectRecord;action.onchange=refresh;age.oninput=refresh;
 const exampleIndex=records.findIndex(({person,index})=>family.demoId==='griffiths'&&person.id==='elin'&&
  person.name==='Elin'&&person.diagnoses[index]?.site==='Breast'&&person.diagnoses[index].age===38&&person.age>=48);
 const example=$('scenarioExample');
 example.hidden=exampleIndex<0;
 example.onclick=()=>{evidence.value=String(exampleIndex);selectRecord();age.value='48';refresh()};
 selectRecord();
 $('scenario').showModal();
}
$('whatIf').onclick=openScenario;
$('endScenario').onclick=()=>$('scenario').close();
