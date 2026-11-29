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
function confirmTreeDeletion(trees){
 const single=trees.length===1;
 const title=single?'Delete '+trees[0].name+'?':'Delete '+trees.length+' demo trees?';
 const list=single?'':'<ul>'+trees.map(tree=>'<li>'+esc(tree.name)+'</li>').join('')+'</ul>';
 const description=single?'This will delete this family tree and its notes from My trees.':'This will delete the following demo trees and their notes from My trees.';
 modal(title,'<p>'+description+'</p>'+list,()=>{
  families=families.filter(tree=>!trees.includes(tree));
  fi=0;id=families[0]?.index||null;save(false);
 },single?'Delete tree':'Delete '+trees.length+' trees');
 $('dlg').classList.add('delete-confirmation');
 $('cancel').textContent=single?'Keep tree':'Keep trees';
 $('cancel').focus();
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
  const label=demo?'Demo trees':'Saved trees';
  section.innerHTML='<div class="tree-group-heading"><h2>'+label+'</h2></div>'+
   '<table class="tree-table" aria-label="'+label+'"><thead><tr><th scope="col">Family tree</th><th class="index-column" scope="col">Index patient</th><th scope="col">People</th><th class="notes-column" scope="col">Notes</th><th scope="col">Actions</th></tr></thead><tbody></tbody></table>';
  const rows=section.querySelector('tbody');
  if(demo&&group.length>1){
   const remove=document.createElement('button');remove.type='button';remove.className='remove-demos';remove.textContent='Delete all demo trees';
   section.querySelector('.tree-group-heading').append(remove);
   remove.onclick=()=>confirmTreeDeletion(group.map(item=>item.family));
  }
  for(const {family:f,index} of group){
   const total=(f.notes||[]).length+f.people.reduce((n,p)=>n+(p.notes||[]).length,0);
   const patient=esc(f.people.find(q=>q.id===f.index).name);
   const row=document.createElement('tr');
   row.innerHTML='<th scope="row"><button type="button" class="open-tree"><strong>'+esc(f.name)+'</strong></button>'+
    '<small class="tree-mobile-detail">Index patient: '+patient+' · '+total+(total===1?' note':' notes')+'</small></th>'+
    '<td class="index-column">'+patient+'</td><td>'+f.people.length+'</td><td class="notes-column">'+total+'</td>'+
    '<td><button type="button" class="delete-tree">Delete</button></td>';
   row.querySelector('.open-tree').onclick=()=>openTree(index);
   const remove=row.querySelector('.delete-tree');
   remove.setAttribute('aria-label','Delete '+f.name);
   remove.onclick=()=>confirmTreeDeletion([f]);
   rows.append(row);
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
 modal('Load pedigree file','<label for="canriskFile">Pedigree text file</label><input id="canriskFile" type="file"><p id="importSummary" role="status">Choose a fictional CanRisk v1–v4 or BOADICEA 2.0 / 4.0 text file. Each family will open as a separate tree.</p>',()=>{
  if(!batch)throw Error('Choose a valid pedigree file.');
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
   const result=readPedigreeUpload(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer()));
   if(!chooser.isConnected||!$('dlg').open||chooser.files[0]!==file)return;
   batch=result;
   $('importSummary').textContent=result.map(f=>(f.canrisk.legacy?'BOADICEA '+f.canrisk.legacy.version+' · ':'')+f.code+' · '+f.people.length+' people · target '+f.people.find(p=>p.id===f.index).name).join(' / ');
   commit.disabled=false;
  }catch(err){if(chooser.isConnected&&$('dlg').open&&chooser.files[0]===file)$('error').textContent=err.message}
 };
}
function showCanRiskInput(){
 const f=fam(),data=canRiskData(f);
 modal('CanRisk input','<p>'+esc(data.version)+' · '+esc(f.code)+'</p><p>Individual inputs below show current model values. Save current CanRisk input to include your pedigree and target risk-factor edits.</p>'+
  (f.fraternalTwinPairs?.length?'<p>'+esc(fraternalTwinDisclosure)+'</p>':'')+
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
 function download(text,suffix,extension='.canrisk.txt'){
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
  const link=document.createElement('a');link.href=url;link.download=f.code+suffix+extension;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 if(data.legacy)$('sourceDownload').textContent='Download original BOADICEA family';
 $('sourceDownload').onclick=()=>data.legacy?download(data.legacy.source,'-original','.bwa.txt'):download(data.original,'-original');
 $('currentInput').onclick=()=>{
  try{download(currentCanRiskInput(f),'-current');$('error').textContent=''}
  catch(err){$('error').textContent=err.message}
 };
}

function editCanRiskFactors(f,target=f.people.find(p=>p.id===f.index),done=showCanRiskInput){
 const settings=canRiskData(f);
 const isIndex=target.id===f.index;
 const existing=isIndex?settings.headers:target.canriskFactorHeaders||[];
 const version=Number(settings.version.match(/CanRisk\s+(\d+)/i)[1]);
 const available=canRiskFactorsForVersion(version);
 modal('Risk factors · '+target.name,select('factorKey','Risk factor',available.map(([key,label])=>[key,label]),available[0][0])+
  '<div id="factorEntry"></div><p class="account-hint">Leave the value empty to remove this factor from the exported input.</p>',()=>{
  const key=val('factorKey');
  const headers=updateCanRiskFactor(existing,key,val('factorValue'));
  if(JSON.stringify([...headers].sort())!==JSON.stringify([...existing].sort())){
   if(key==='Ethnicity'){
    const previous=existing.find(h=>h.toLowerCase().startsWith('##ethnicity='))?.slice('##ethnicity='.length);
    if(previous&&!codedCanRiskEthnicity(previous))target.canriskEthnicitySource=previous;
   }
   if(isIndex)f.canrisk={...settings,headers};else target.canriskFactorHeaders=headers;
   clearPersonResults(target);save(false);
  }
  done();return false;
 },'Save factor');
 function pick(){
  const [key,label,type]=available.find(row=>row[0]===val('factorKey'));
  const prefix='##'+key.toLowerCase()+'=';
  const current=existing.find(line=>line.toLowerCase().startsWith(prefix))?.slice(prefix.length)||'';
  if(type==='ethnicity'){
   const selected=codedCanRiskEthnicity(current);
   const choices=[['','Unspecified'],...canRiskEthnicityValues.map(v=>[v,v==='NA'?'Not available':v.replace(';',' · ').replace(', please describe','')])];
   if(current&&!selected)choices.unshift(['review','Choose a standard category']);
   $('factorEntry').innerHTML=select('factorValue',label,choices,selected||(current?'review':''))+
    (current&&!selected?'<p>The existing description needs a standard category before it can be sent to Cambridge.</p>':'');
   const source=current&&!selected?current:target.canriskEthnicitySource;
   if(source)$('factorEntry').insertAdjacentHTML('beforeend','<details><summary>Original description in openAllele</summary><p>'+esc(source)+'</p></details>');
  }else if(type.includes(' ')){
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
 const mapping=p.canriskLabMapping;
 const reviewed=!!(p.labRef||p.familialKey||p.variantClass&&p.variantClass!=='unreviewed');
 const finding=reviewed?'<p><b>Laboratory finding</b> · '+esc(p.variant)+'<br>'+esc(p.variantClass)+' · '+esc(p.labRef)+'</p>':'';
 const status=mapping?'<p>'+esc(mapping.evidence===canRiskLabEvidence(p)?'Confirmed model test':'Evidence changed · review this mapping')+' · '+esc(mapping.gene)+' '+esc(mapping.code)+'</p><button type="button" id="unlinkCanRiskTest">Remove model mapping</button>':'';
 modal('Model inputs · '+p.name,finding+status+select('individualField','Field',choices.map(k=>[k,labels[k.toLowerCase()]||k]),mapping?.gene||choices[0])+'<div id="individualEntry"></div>',()=>{
  const key=val('individualField');
  const value=key.toLowerCase()==='er:pr:her2:ck14:ck56'?Array.from($('individualEntry').querySelectorAll('select'),e=>e.value).join(':'):val('individualValue');
  if($('confirmLabTest'))reconcileCanRiskLabTest(f,p,key,value,$('confirmLabTest').checked);
  else setCanRiskIndividualField(f,p,key,value);
  save();showCanRiskInput();return false;
 },'Save input');
 act('unlinkCanRiskTest',()=>{delete p.canriskLabMapping;save();editModelPerson(f,p,source)});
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
   if(reviewed&&['pathogenic','likely-pathogenic','negative'].includes(p.variantClass)){
    html+='<label><input id="confirmLabTest" type="checkbox" required> I checked the laboratory report and confirm that this gene, test method and result describe the recorded finding'+(type==='hoxb13'?' for the HOXB13 p.Gly84Glu variant':'')+'.</label>';
    if(mapping&&mapping.gene!==key)html+='<p>This will replace the confirmed mapping for '+esc(mapping.gene)+'.</p>';
   }else if(reviewed)html+='<p>Mapping requires a reviewed pathogenic, likely pathogenic or negative laboratory finding.</p>';
  }
  $('individualEntry').innerHTML=html;
  if($('confirmLabTest'))$('individualValue').onchange=()=>{$('confirmLabTest').checked=false};
 }
 $('individualField').onchange=pick;pick();
}
