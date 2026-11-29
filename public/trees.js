'use strict';
let showingTrees=false;
function showTrees(){
 showingTrees=true;render();
}
function openTree(index){
 const f=families[index];if(!f)return;
 showingTrees=false;fi=index;id=f.index;tab=f.demoId==='wynne'?'Risk & testing':'History';
 setView('pedigree',true);render();
}
function renderTreeLibrary(){
 const home=showingTrees||!families.length;
 document.body.classList.toggle('tree-library',home);
 $('myTrees').hidden=false;$('treeLibrary').hidden=!home;
 if(!home)return false;
 const list=$('savedTrees');list.replaceChildren();
 const examplesIndex=examples();
 for(const demo of [false,true]){
  const group=families.map((family,index)=>({family,index})).filter(({family})=>examplesIndex.some(e=>family.index===e.index&&family.code===e.code)===demo);
  if(!group.length)continue;
  const section=document.createElement('section');section.className='tree-group';
  section.innerHTML='<h2>'+(demo?'Demo trees':'Saved trees')+'</h2><div class="tree-cards"></div>';
  if(demo&&group.length>1){
   const remove=document.createElement('button');remove.type='button';remove.className='remove-demos';remove.textContent='Remove all demo trees';
   section.querySelector('h2').append(remove);
   remove.onclick=()=>modal('Remove '+group.length+' demo trees?','<p>This removes these demo trees, including your edits and notes on them. Your other trees stay in My trees. Earlier saved revisions are retained.</p><ul>'+group.map(x=>'<li>'+esc(x.family.name)+'</li>').join('')+'</ul>',()=>{
    const demos=new Set(group.map(x=>x.family));families=families.filter(f=>!demos.has(f));fi=0;id=families[0]?.index||null;save(false);
   },'Remove demo trees');
  }
  for(const {family:f,index} of group){
   const total=(f.notes||[]).length+f.people.reduce((n,p)=>n+(p.notes||[]).length,0);
   const card=document.createElement('article');card.className='tree-entry';
   card.innerHTML='<button type="button" class="open-tree"><strong>'+esc(f.name)+'</strong><span>'+f.people.length+' '+(f.people.length===1?'person':'people')+' · '+total+' '+(total===1?'note':'notes')+'</span><small>Index patient · '+esc(f.people.find(q=>q.id===f.index).name)+'</small></button><button type="button" class="delete-tree">Remove</button>';
   card.querySelector('.open-tree').onclick=()=>openTree(index);
   card.querySelector('.delete-tree').setAttribute('aria-label','Remove '+f.name);
   card.querySelector('.delete-tree').onclick=()=>modal('Remove '+f.name+'?','<p>This removes the tree and its notes from your workspace. Earlier saved revisions are retained.</p>',()=>{
    families.splice(index,1);fi=0;id=families[0]?.index||null;save(false);
   },'Remove tree');
   section.querySelector('.tree-cards').append(card);
  }
  list.append(section);
 }
 if(!families.length)list.innerHTML='<p class="empty-trees">Your workspace is empty. Create a tree to start a family history.</p>';
 return true;
}
function createTree(){
 modal('Create a family tree',input('fn','Tree name','','text','maxlength="240" required placeholder="e.g. Harper family"')+
 input('nm','Index patient name','','text','maxlength="240" required placeholder="Who is the history about?"')+
 select('sex','Sex recorded at birth',[['U','Unknown'],['F','Female'],['M','Male']],'U')+
 '<fieldset class="creation-method"><legend>How would you like to start?</legend><label><input type="radio" name="buildMode" value="manual" checked><span><b>Build by hand</b><small>Add relatives and diagnoses on the pedigree.</small></span></label><label><input type="radio" name="buildMode" value="text"><span><b>From a family history</b><small>Paste a note to build a draft you can adjust on the tree.</small></span></label></fieldset><div id="newNarrative" hidden><label for="initialNote">Family history</label><textarea maxlength="12000" id="initialNote" placeholder="Mum had breast cancer at 42. My maternal grandfather had prostate cancer at 65."></textarea></div>',()=>{
  if(!val('fn')||!val('nm'))throw Error('Enter the tree name and index patient.');
  if(families.length>=100)throw Error('This workspace already contains 100 trees.');
  const key=crypto.randomUUID(),base=makePerson(key,val('nm'),val('sex'),null);
  const family={name:val('fn'),code:'KF-'+key.replaceAll('-','').slice(0,12).toUpperCase(),index:key,people:[base]};
  const fromText=document.querySelector('input[name="buildMode"]:checked').value==='text';
  function commit(f){families.push(f);fi=families.length-1;id=key;tab='History';showingTrees=false;setView('pedigree',true);save(false)}
  if(fromText){
   const note=val('initialNote');buildFromHistory(family,base,note,commit);return;
  }
  commit(family);
 },'Create tree');
 for(const radio of document.querySelectorAll('input[name="buildMode"]'))radio.onchange=()=>{
  const narrative=radio.value==='text';$('newNarrative').hidden=!narrative;$('initialNote').required=narrative;$('commit').textContent=narrative?'Build draft tree':'Create tree';
 };
}
function noteList(owner){
 return (owner.notes||[]).slice().reverse().map(n=>'<article class="record note-entry"><small>'+esc(new Date(n.updated).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}))+'</small><p>'+esc(n.body)+'</p><button type="button" data-note="'+esc(n.id)+'">Edit note</button></article>').join('')||'<p class="sub">No notes yet.</p>';
}
function editNote(owner,existing){
 modal(existing?'Edit note':'Add note for '+owner.name,'<label for="noteBody">Note</label><textarea id="noteBody" required maxlength="4000" rows="6" placeholder="Record a question, observation or follow-up…"></textarea>',()=>{
  const body=val('noteBody');if(!body)throw Error('Enter a note.');
  const updated=new Date().toISOString();
  if(existing)Object.assign(existing,{body,updated});
  else{owner.notes??=[];if(owner.notes.length>=100)throw Error('This record already has 100 notes.');owner.notes.push({id:crypto.randomUUID(),body,updated})}
  save(false);
 });
 $('noteBody').value=existing?.body||'';
}
function bindNotes(root,owner){
 root.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>editNote(owner,owner.notes.find(n=>n.id===b.dataset.note)));
}
function familyNotes(){
 const f=fam();
 modal('Notes · '+f.name,noteList(f),()=>{editNote(f);return false},'Add family note');
 bindNotes($('fields'),f);
}

function loadCanRisk(){
 let batch=null;
 modal('Load CanRisk file','<label for="canriskFile">Pedigree text file</label><input id="canriskFile" type="file"><p id="importSummary" role="status">Choose a fictional CanRisk v1–v4 file. Each family will open as a separate tree.</p>',()=>{
  if(!batch)throw Error('Choose a valid CanRisk file.');
  const all=[...families,...batch];
  if(all.length>100||all.reduce((n,f)=>n+f.people.length,0)>1000)throw Error('The import exceeds this workspace’s family or person limit.');
  if(serverBacked&&(blocked||!workspaceScope))throw Error('Reload your workspace before importing.');
  if(new Blob([JSON.stringify({families:all,version:revision,scope:workspaceScope})]).size>1024*1024)throw Error('The imported file exceeds the workspace storage limit.');
  if(!serverBacked)localStorage.setItem('kinfield-v1',JSON.stringify(all));
  const start=families.length;
  families=all;treeMode='diagram';openTree(start);save(false);
 },'Import and open');
 const chooser=$('canriskFile'),commit=$('commit');
 commit.disabled=true;
 // Other dialogs reuse this same submit button.
 $('dlg').addEventListener('close',()=>{commit.disabled=false},{once:true});
 chooser.onchange=async()=>{
  const file=chooser.files[0];batch=null;commit.disabled=true;$('error').textContent='';
  $('importSummary').textContent='';
  if(!file)return;
  try{
   if(file.size>1024*1024)throw Error('Choose a pedigree file under 1 MiB.');
   const result=readCanRiskFile(await file.text());
   if(!chooser.isConnected||!$('dlg').open||chooser.files[0]!==file)return;
   batch=result;
   $('importSummary').textContent=result.map(f=>f.code+' · '+f.people.length+' people · target '+f.people.find(p=>p.id===f.index).name).join(' / ');
   commit.disabled=false;
  }catch(err){if(chooser.isConnected&&$('dlg').open&&chooser.files[0]===file)$('error').textContent=err.message}
 };
}
function showCanRiskInput(){
 const f=fam(),data=canRiskData(f);
 modal('CanRisk input','<p>'+esc(data.version)+' · '+esc(f.code)+'</p><p>Individual inputs below show current model values. Save current CanRisk input to include your pedigree and target risk-factor edits.</p>'+
  '<button type="button" id="editFactors">Edit target risk factors</button><details><summary>Current target risk factors</summary>'+data.headers.map(h=>'<p>'+esc(h.replace(/^#+/,''))+'</p>').join('')+(data.headers.length?'':'<p>No header risk factors supplied.</p>')+'</details>'+
  '<label for="sourcePerson">Individual input</label><select id="sourcePerson"></select><button id="editModelPerson" type="button">Edit individual inputs</button><dl id="sourceValues"></dl><button id="currentInput" type="button">Save current CanRisk input</button> <button id="sourceDownload" type="button">Download original pedigree</button> <a href="https://www.canrisk.org/canrisk_tool/" target="_blank" rel="noreferrer">Open CanRisk</a>',()=>{},'Done');
 act('editFactors',()=>editCanRiskFactors(f));
 const source=canRiskSource(f);
 $('sourceDownload').hidden=!data.original;
 $('sourcePerson').innerHTML=opts(f.people.map(p=>[p.id,p.name+' · '+p.id]),id);
 function fields(){
  const p=f.people.find(q=>q.id===$('sourcePerson').value);
  const values=modelPersonValues(data.columns,source.people.find(q=>q.id===p.id),p);
  $('sourceValues').innerHTML=data.columns.map((name,i)=>['name','famid','individ','fathid','mothid','target','sex','dead','age','bc1','bc2','oc','pro','pan'].includes(name.toLowerCase())?'':'<div><dt>'+esc(name)+'</dt><dd>'+esc(values[i])+'</dd></div>').join('');
 }
 fields();$('sourcePerson').onchange=fields;
 act('editModelPerson',()=>editModelPerson(f,f.people.find(p=>p.id===$('sourcePerson').value),source));
 function download(text,suffix){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
  const link=document.createElement('a');link.href=url;link.download=f.code+suffix+'.canrisk.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 $('sourceDownload').onclick=()=>download(data.original,'-original');
 $('currentInput').onclick=()=>{
  try{download(currentCanRiskInput(f),'-current');$('error').textContent=''}
  catch(err){$('error').textContent=err.message}
 };
}

function editCanRiskFactors(f){
 const settings=canRiskData(f);
 const version=Number(settings.version.match(/CanRisk\s+(\d+)/i)[1]);
 const available=canRiskFactors.filter(([key])=>version>=3||!['Stratus','Volpara','Ethnicity','PRS_PC'].includes(key));
 modal('Target risk factors',select('factorKey','Risk factor',available.map(([key,label])=>[key,label]),available[0][0])+
  '<div id="factorEntry"></div><p class="account-hint">Leave the value empty to remove this factor from the exported input.</p>',()=>{
  const headers=updateCanRiskFactor(settings.headers,val('factorKey'),val('factorValue'));
  f.canrisk={...settings,headers};
  save();showCanRiskInput();return false;
 },'Save factor');
 function pick(){
  const [key,label,type]=available.find(row=>row[0]===val('factorKey'));
  const prefix='##'+key.toLowerCase()+'=';
  const current=settings.headers.find(line=>line.toLowerCase().startsWith(prefix))?.slice(prefix.length)||'';
  if(type.includes(' ')){
   const choices=[['','Unspecified'],...type.split(' ').map(v=>[v,({Y:'Yes',N:key==='MHT_use'?'Never':'No',F:'Former use',E:'Current oestrogen-only',C:'Current combined or other'})[v]||v])];
   if(current&&!choices.some(([v])=>v===current))choices.push([current,current]);
   $('factorEntry').innerHTML=select('factorValue',label,choices,current);
  }else{
   $('factorEntry').innerHTML=input('factorValue',label,current,'text','maxlength="200"');
   if(type==='prs')$('factorEntry').insertAdjacentHTML('beforeend','<small>Format: alpha=0.45, zscore=1.8</small>');
  }
 }
 $('factorKey').onchange=pick;pick();
}

function editModelPerson(f,p,source){
 const columns=canRiskData(f).columns,original=source.people.find(q=>q.id===p.id);
 const choices=columns.filter(k=>/^(yob|ashkn|mztwin|BRCA[12]|PALB2|ATM|CHEK2|BARD1|RAD51[CD]|BRIP1|HOXB13|ER:PR:HER2:CK14:CK56)$/i.test(k));
 const labels={yob:'Year of birth',ashkn:'Ashkenazi ancestry',mztwin:'Identical twin group','er:pr:her2:ck14:ck56':'Tumour pathology'};
 modal('Model inputs · '+p.name,select('individualField','Field',choices.map(k=>[k,labels[k.toLowerCase()]||k]),choices[0])+'<div id="individualEntry"></div>',()=>{
  const key=val('individualField');
  const value=key.toLowerCase()==='er:pr:her2:ck14:ck56'?Array.from($('individualEntry').querySelectorAll('select'),e=>e.value).join(':'):val('individualValue');
  setCanRiskIndividualField(f,p,key,value);save();showCanRiskInput();return false;
 },'Save input');
 function pick(){
  const key=val('individualField'),type=key.toLowerCase(),value=modelPersonValues(columns,original,p)[columns.indexOf(key)];
  const choice=(pairs)=>select('individualValue',labels[type]||key,pairs,value);
  let html;
  if(type==='yob')html=input('individualValue','Year of birth (0 if unknown)',value,'number','min="0" max="9999" step="1" required');
  else if(type==='ashkn')html=choice([['0','No'],['1','Yes']]);
  else if(type==='mztwin')html=choice([...('0123456789A')].map(v=>[v,v==='0'?'No group':'Group '+v]));
  else if(type==='er:pr:her2:ck14:ck56')html=key.split(':').map((marker,i)=>select('marker'+i,marker,[['0','Unknown'],['N','Negative'],['P','Positive']],value.split(':')[i]||'0')).join('');
  else{
   const options=[['0:0','Untested']];
   if(type==='hoxb13')options.push(['T:HET','Direct test · heterozygous'],['T:HOM','Direct test · homozygous'],['T:N','Direct test · negative']);
   else for(const [code,name] of [['S','Mutation search'],['T','Direct test']])options.push([code+':P',name+' · positive'],[code+':N',name+' · negative']);
   html=choice(options);
  }
  $('individualEntry').innerHTML=html;
 }
 $('individualField').onchange=pick;pick();
}
