'use strict';
function openHistoryIntake(note='',family=fam(),base=person(),onCreate=null){
 modal('Family history for '+base.name,'<p>Describe the family from '+esc(base.name)+'’s perspective. Include the side of the family and age at diagnosis when known.</p><label for="narr">Fictional family history</label><textarea id="narr" required maxlength="12000" placeholder="Mum had breast cancer at 42 and ovarian cancer at 58. Maternal grandfather: prostate cancer at 65."></textarea><button type="button" id="exampleNote">Use example note</button>',()=>{
  const text=val('narr');buildFromHistory(family,base,text,onCreate);
 },'Build from note');
 $('narr').value=note;act('exampleNote',()=>{if(!$('narr').value.trim())$('narr').value='Mum had breast cancer at 42 and ovarian cancer at 58. Maternal grandfather: prostate cancer at 65. My sister is unaffected. Uncle possibly had bowel cancer.';else $('error').textContent='Clear the note before loading the example.'});
}
function reviewHistoryIntake(family,base,text,rows,onCreate=null){
 const api={matches,addRelative};
 modal('Review family history','<p>Check each source statement against the proposed person and finding. Applied diagnoses are saved as family reported.</p><button type="button" id="reviseNote">Edit original note</button><div id="intakeRows"></div>',()=>{
  const items=rows.map((row,i)=>({row:read(i),target:val('target'+i)}));
  if(items.every(x=>x.target==='skip'))throw Error('Choose at least one entry to apply.');
  const result=applyHistory(family,base.id,items,api);
  if(onCreate)onCreate(result.family);
  else if(result.changes){families[fi]=result.family;save()}
  $('notice').textContent=(result.changes?'Family history updated.':'No new changes.')+(result.duplicates?' Already recorded: '+result.duplicates+'.':'');
 },'Apply reviewed entries');
 act('reviseNote',()=>openHistoryIntake(text,family,base,onCreate));
 function read(i){const age=val('atAge'+i);return {...rows[i],rel:val('relation'+i),name:val('relativeName'+i),site:val('primarySite'+i),kind:val('finding'+i),age:age===''?null:Number(age)}}
 function refreshTargets(i,prefer=true){
  const r=read(i),qs=r.rel?intakeCandidates(family,base,r,api):[];
  const canCreate=r.rel&&r.rel!=='self'&&!(qs.length&&(/^(mother|father)$|grand/.test(r.rel)||qs.some(q=>r.name&&q.name.toLowerCase()===r.name.toLowerCase())));
  let target='skip';
  if(prefer&&r.rel){
   target=r.rel==='self'?base.id:suggestedMatch(qs,r);
   if(target==='skip'&&!qs.length&&canCreate)target='new';
  }
  $('target'+i).innerHTML=opts([['skip','Skip this entry'],...qs.map(q=>[q.id,q.name]),...(canCreate?[['new','Create '+(r.name||r.rel)]]:[])],target);
 }
 rows.forEach((r,i)=>{
  const card=document.createElement('section');card.className='record intake-row';
  card.innerHTML='<b id="rowTitle'+i+'">'+(r.rel?esc(r.rel)+' · '+esc(r.kind==='unaffected'?'No cancer reported':r.site+(r.age!==null?' at '+r.age:'')):'Needs clarification')+'</b><blockquote>'+esc(r.raw)+'</blockquote>'+
   '<details '+(!r.rel?'open':'')+'><summary>Edit interpretation</summary>'+
   select('relation'+i,'Relationship to '+esc(base.name),[['','Choose relationship'],...intakeRelations.map(k=>[k,k])],r.rel||'')+
   input('relativeName'+i,'Name, if stated',r.name||'','text','maxlength="120"')+
   select('finding'+i,'Finding',[['diagnosis','Cancer diagnosis'],['unaffected','No personal cancer history']],r.kind||'diagnosis')+
   '<div id="dxFields'+i+'">'+input('primarySite'+i,'Primary cancer site',r.site||'','text','maxlength="200"')+input('atAge'+i,'Age at diagnosis',r.age??'','number',range)+'</div></details>'+
   select('target'+i,'Apply to',[],'')+(!r.rel&&!uncertain.test(r.raw)&&globalThis.LanguageModel?'<button type="button" id="suggest'+i+'">Ask on-device AI</button>':'')+'<small id="rowMsg'+i+'" role="status"></small>';
  $('intakeRows').append(card);
  function sync(){
   const row=read(i);$('dxFields'+i).hidden=row.kind==='unaffected';
   $('rowTitle'+i).textContent=row.rel?row.rel+' · '+(row.kind==='unaffected'?'No cancer reported':(row.site||'Choose a site')+(row.age!==null?' at '+row.age:'')):'Needs clarification';
  }
  refreshTargets(i);sync();
  for(const key of ['relation','relativeName'])$(key+i).oninput=()=>{refreshTargets(i,false);sync()};
  for(const key of ['finding','primarySite','atAge'])$(key+i).oninput=sync;
  act('suggest'+i,async()=>{
   const btn=$('suggest'+i),msg=$('rowMsg'+i);btn.disabled=true;msg.textContent='Checking the on-device model…';
   try{
    if(await LanguageModel.availability()==='unavailable')throw Error();
    const limitMessage=await aiRequestNotice();if(limitMessage){msg.textContent=limitMessage;return}
    const draft=await modelHistory(r.raw,LanguageModel);
    if(!btn.isConnected||!$('dlg').open)return;
    if(!draft){msg.textContent='The model could not resolve this statement. Review it manually.';return}
    $('relation'+i).value=draft.rel;$('relativeName'+i).value=draft.name;$('primarySite'+i).value=draft.site;$('atAge'+i).value=draft.age??'';$('finding'+i).value='diagnosis';
    refreshTargets(i,false);sync();msg.textContent='AI suggestion. Check the source and choose a person to apply it.';
   }catch{msg.textContent='On-device AI is unavailable. You can review this statement manually.'}
   finally{btn.disabled=false}
  });
 });
}

function buildFromHistory(f,base,note,onCreate){
 const result=draftHistory(f,base.id,note,{matches,addRelative,relationshipSlots,parseHistory});
 if(result.unchanged){$('notice').textContent='This source note is already on this tree.';return}
 if(onCreate)onCreate(result.family);
 else {families[fi]=result.family;setView('pedigree',true);save()}
}
function renderDraftReview(f){
 const box=$('draftReview'),drafts=f.historyDrafts||[];
 box.hidden=!drafts.length;if(!drafts.length)return;
 const total=drafts.reduce((n,d)=>n+d.pending.length,0);
 box.innerHTML='<strong>From your family history</strong><p>'+f.people.length+' people on the tree · '+(total?total+' source '+(total===1?'detail':'details')+' to review':'Source history saved')+'</p><button id="showDraftSources">Review source notes</button>';
 act('showDraftSources',()=>showDraftSources(f));
}
function showDraftSources(f){
 const drafts=f.historyDrafts;
 modal('Source notes',drafts.map((d,i)=>'<section class="record"><details><summary>Original note · '+esc(f.people.find(p=>p.id===d.base)?.name)+'</summary><p class="source-excerpt">'+esc(d.text)+'</p></details>'+d.pending.map((x,j)=>{
  const person=f.people.find(q=>q.id===x.person);
  return '<article class="record"><strong>'+esc(x.reason)+'</strong><p>'+esc(x.raw)+'</p>'+(person?'<button type="button" data-person="'+esc(person.id)+'">Open '+esc(person.name)+'</button> ':'')+'<button type="button" data-interpret="'+i+'-'+j+'">Interpret detail</button> <button type="button" data-resolve="'+i+'-'+j+'">Mark reviewed</button></article>';
 }).join('')+'</section>').join(''),()=>{},'Done');
 function remove(d,j){d.pending.splice(j,1);save(false)}
 for(const b of $('fields').querySelectorAll('[data-person]'))b.onclick=()=>{$('dlg').close();showPerson(b.dataset.person,'History')};
 for(const b of $('fields').querySelectorAll('[data-resolve]'))b.onclick=()=>{const [i,j]=b.dataset.resolve.split('-').map(Number);remove(drafts[i],j);showDraftSources(f)};
 for(const b of $('fields').querySelectorAll('[data-interpret]'))b.onclick=()=>{
  const [i,j]=b.dataset.interpret.split('-').map(Number),d=drafts[i],detail=d.pending[j];
  const base=f.people.find(p=>p.id===(detail.person||d.base));
  const rows=detail.person?[{raw:detail.raw,group:0,rel:'self',name:base.name,kind:'diagnosis',site:'',age:null}]:[{raw:detail.raw,group:0}];
  reviewHistoryIntake(f,base,detail.raw,rows,updated=>{updated.historyDrafts[i].pending.splice(j,1);families[fi]=updated;save()});
 };
}
function editBiologicalParents(f,p){
 const twin=fraternalTwinOf(f,p),members=twin?[p,twin]:[p];
 const descendants=new Set(members.map(q=>q.id));
 let size=0;
 while(size!==descendants.size){size=descendants.size;for(const q of f.people)if(q.parents.some(id=>descendants.has(id)))descendants.add(q.id)}
 const candidates=f.people.filter(q=>!descendants.has(q.id));
 const nameCounts=new Map();
 for(const q of candidates)nameCounts.set(q.name,(nameCounts.get(q.name)||0)+1);
 const options=[['','Unspecified'],...candidates.map(q=>[q.id,nameCounts.get(q.name)>1?q.name+' · '+q.id:q.name])];
 modal('Biological parents of '+p.name,(twin?'<p>These parent links apply to both recorded twins, '+esc(p.name)+' and '+esc(twin.name)+'.</p>':'')+select('parentOne','First parent',options,p.parents[0]||'')+select('parentTwo','Second parent',options,p.parents[1]||''),()=>{
  const ids=[val('parentOne'),val('parentTwo')].filter(Boolean);
  if(new Set(ids).size!==ids.length)throw Error('Choose two different parents.');
  if(ids.some(id=>!candidates.some(q=>q.id===id)))throw Error('Choose a parent from the available family members.');
  if(ids.length===p.parents.length&&ids.every(id=>p.parents.includes(id)))return;
  for(const q of members){q.parents=[...ids];if(ids.length){delete q.draftRelation;delete q.draftAnchor}}
  save();
 });
}
function placeDraftRelative(f,p){
 modal('Place '+p.name,select('draftSide','Which side of the family?',[['','Choose a side'],['maternal','Maternal'],['paternal','Paternal']],''),
 ()=>{
  const side=val('draftSide');if(!side)throw Error('Choose a side.');
  const next=structuredClone(f),member=next.people.find(q=>q.id===p.id),anchor=next.people.find(q=>q.id===p.draftAnchor);
  if(!anchor)throw Error('Choose biological parents in the person editor.');
  if(fraternalTwinOf(next,member))throw Error('Use Edit biological parents to place both recorded twins together.');
  const rel=side+' '+p.draftRelation;
  if(rel.includes('grand')&&matches(next,anchor,{rel}).length)throw Error('This grandparent position is occupied. Review the existing parent links.');
  if(member.parents.length||next.people.some(q=>q.parents.includes(member.id)))throw Error('This person already has biological links. Use Edit biological parents to review them.');
  const placed=addRelative(next,anchor,rel,member.name);
  member.parents=placed.parents;
  for(const q of next.people)q.parents=q.parents.map(id=>id===placed.id?member.id:id);
  next.people=next.people.filter(q=>q.id!==placed.id);
  delete member.draftRelation;delete member.draftAnchor;
  for(const d of next.historyDrafts)d.pending=d.pending.filter(x=>x.person!==member.id||x.reason!=='Place this relative on the correct branch');
  families[fi]=next;save();
 },'Place relative');
}
function removeDraftPerson(f,p){
 modal('Remove '+p.name+'?','<p>This removes the person, their diagnoses and notes, and unlinks them from their children. The original source history is retained.</p>',()=>{
  setFraternalTwin(f,p,'');
  f.people=f.people.filter(q=>q.id!==p.id);
  for(const q of f.people){q.parents=q.parents.filter(k=>k!==p.id);if(q.draftAnchor===p.id){delete q.draftAnchor}}
  for(const d of f.historyDrafts){if(d.base===p.id)d.base=f.index;for(const item of d.pending)if(item.person===p.id)delete item.person}
  id=f.index;tab='History';save();
 },'Remove person');
}
