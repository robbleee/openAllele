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
 '<fieldset class="creation-method"><legend>How would you like to start?</legend><label><input type="radio" name="buildMode" value="manual" checked><span><b>Build by hand</b><small>Add relatives and diagnoses on the pedigree.</small></span></label><label><input type="radio" name="buildMode" value="text"><span><b>From a family history</b><small>Write or paste a note, then review the proposed relatives.</small></span></label></fieldset><div id="newNarrative" hidden><label for="initialNote">Family history</label><textarea maxlength="12000" id="initialNote" placeholder="Mum had breast cancer at 42. My maternal grandfather had prostate cancer at 65."></textarea></div>',()=>{
  if(!val('fn')||!val('nm'))throw Error('Enter the tree name and index patient.');
  if(families.length>=100)throw Error('This workspace already contains 100 trees.');
  const key=crypto.randomUUID(),base=makePerson(key,val('nm'),val('sex'),null);
  const family={name:val('fn'),code:'KF-'+key.replaceAll('-','').slice(0,12).toUpperCase(),index:key,people:[base]};
  const fromText=document.querySelector('input[name="buildMode"]:checked').value==='text';
  function commit(f){families.push(f);fi=families.length-1;id=key;tab='History';showingTrees=false;setView('pedigree',true);save(false)}
  if(fromText){
   const note=val('initialNote');reviewHistoryIntake(family,base,note,parseHistory(note),commit);return false;
  }
  commit(family);
 },'Create tree');
 for(const radio of document.querySelectorAll('input[name="buildMode"]'))radio.onchange=()=>{
  const narrative=radio.value==='text';$('newNarrative').hidden=!narrative;$('initialNote').required=narrative;$('commit').textContent=narrative?'Preview relatives':'Create tree';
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
