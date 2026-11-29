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
 const f=fam(),data=f.canrisk;
 modal('Imported CanRisk input','<p>'+esc(data.version)+' · '+esc(f.code)+'</p><p>These are the values from the uploaded file. Kinfield edits are saved in My trees.</p>'+
  '<details><summary>Target risk factors</summary>'+data.headers.map(h=>'<p>'+esc(h.replace(/^#+/,''))+'</p>').join('')+(data.headers.length?'':'<p>No header risk factors supplied.</p>')+'</details>'+
  '<label for="sourcePerson">Individual input</label><select id="sourcePerson"></select><dl id="sourceValues"></dl><button id="currentInput" type="button">Save current CanRisk input</button> <button id="sourceDownload" type="button">Download original pedigree</button> <a href="https://www.canrisk.org/canrisk_tool/" target="_blank" rel="noreferrer">Open CanRisk</a>',()=>{},'Done');
 const source=readCanRiskFile(data.original)[0];
 $('sourcePerson').innerHTML=opts(source.people.map(p=>[p.id,p.name+' · '+p.id]),source.people.some(p=>p.id===id)?id:source.index);
 function fields(){
  const p=source.people.find(q=>q.id===$('sourcePerson').value);
  $('sourceValues').innerHTML=data.columns.map((name,i)=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(p.canriskValues[i])+'</dd></div>').join('');
 }
 fields();$('sourcePerson').onchange=fields;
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
