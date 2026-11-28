'use strict';
function openHistoryIntake(note='',family=fam(),base=person(),onCreate=null){
 modal('Family history for '+base.name,'<p>Describe the family from '+esc(base.name)+'’s perspective. Include the side of the family and age at diagnosis when known.</p><label for="narr">Fictional family history</label><textarea id="narr" required maxlength="12000" placeholder="Mum had breast cancer at 42 and ovarian cancer at 58. Maternal grandfather: prostate cancer at 65."></textarea><button type="button" id="exampleNote">Use example note</button>',()=>{
  const text=val('narr');reviewHistoryIntake(family,base,text,parseHistory(text),onCreate);return false;
 },'Preview pedigree changes');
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
