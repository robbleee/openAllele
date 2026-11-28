'use strict';
const informalKin={children:'child',mum:'mother',mom:'mother',dad:'father',m:'mother',f:'father',mgm:'maternal grandmother',mgf:'maternal grandfather',pgm:'paternal grandmother',pgf:'paternal grandfather',maunt:'maternal aunt',paunt:'paternal aunt',gran:'grandmother',nan:'grandmother',grandma:'grandmother',grandad:'grandfather',granddad:'grandfather',patient:'self',proband:'self',i:'self'};
const kinPattern=/\b(?:(maternal|paternal|mat\.?|pat\.?)\s+)?(grandmothers?|grandfathers?|grandmas?|grandd?ads?|grandparents?|aunt(?:ie)?s?|uncles?|cousins?|sisters?|brothers?|daughters?|sons?|mothers?|fathers?|mum|mom|dad|gran|nan|mgm|mgf|pgm|pgf|maunt|paunt|siblings?|children|child|wife|husband|partner|patient|proband|i)\b/gi;
const siteMap={breast:'Breast',ovarian:'Ovarian',ovary:'Ovarian',bowel:'Colorectal',colon:'Colorectal',rectal:'Colorectal',colorectal:'Colorectal',pancreatic:'Pancreatic',pancreas:'Pancreatic',prostate:'Prostate',endometrial:'Endometrial',uterine:'Uterine',lung:'Lung',kidney:'Kidney',renal:'Renal',gastric:'Gastric',stomach:'Stomach',melanoma:'Melanoma',thyroid:'Thyroid',bladder:'Bladder',lymphoma:'Lymphoma',leukaemia:'Leukaemia'};
const relationSex={aunt:'F',uncle:'M',grandmother:'F',grandfather:'M',wife:'F',husband:'M'};
const quantity={one:1,two:2,three:3,four:4,five:5,six:6};
function normaliseKin(raw){
 return raw.replace(/[’‘]/g,"'").replace(/\b(aunt|uncle|grandmother|grandfather) on (?:my |the )?(mum|mother|mom|dad|father)'?s? side\b/gi,(_,r,p)=>(/^(dad|father)$/i.test(p)?'paternal ':'maternal ')+r).replace(/\bon (?:my |the )?(mum|mother|mom|dad|father)'?s? side\b/gi,(_,p)=>(/^(dad|father)$/i.test(p)?'paternal':'maternal')+' side').replace(/\b(mum|mother|mom|father|dad)'?s\s+(mum|mother|mom|dad|father|sister|brother)\b/gi,(_,p,r)=>{
  const side=/^(dad|father)$/i.test(p)?'paternal':'maternal';
  return side+' '+(/^(dad|father)$/i.test(r)?'grandfather':/^(mum|mom|mother)$/i.test(r)?'grandmother':/^sister$/i.test(r)?'aunt':'uncle');
 });
}
function draftHistory(family,baseId,note,api){
 const text=note.trim();if(!text||text.length>12000)throw Error('Enter up to 12,000 characters of family history.');
 const f=structuredClone(family),base=f.people.find(p=>p.id===baseId);
 f.historyDrafts??=[];
 if(f.historyDrafts.some(d=>d.base===baseId&&d.text===text))return {family:f,unchanged:true};
 if(f.historyDrafts.length>=50)throw Error('This tree already has 50 source notes.');
 const draft={id:crypto.randomUUID(),base:baseId,text,pending:[]},initial=f.people.length;
 const flag=(raw,reason,p)=>{if(!draft.pending.some(x=>x.raw===raw&&x.reason===reason&&x.person===p?.id))draft.pending.push({raw,reason,...(p?{person:p.id}:{})})};
 function identify(anchor,rel,name,multiple,raw){
  if(rel==='self')return anchor;
  const linked=Object.hasOwn(api.relationshipSlots,rel);
  const candidates=linked?api.matches(f,anchor,{rel}):f.people.filter(p=>p.draftRelation===rel&&p.draftAnchor===anchor.id);
  const named=name?candidates.filter(p=>p.name.toLowerCase()===name.toLowerCase()):[];
  if(named.length===1)return named[0];
  const unique=/^(mother|father)$|grand(mother|father)$/.test(rel)&&linked;
  if(!multiple&&candidates.length===1&&(!name||unique&&/^Unnamed /.test(candidates[0].name))){
   if(name)candidates[0].name=name;return candidates[0];
  }
  if(named.length>1||unique&&candidates.length||!name&&candidates.length&&!multiple){flag(raw,'Choose the matching relative');return null}
  let p;
  if(linked){
   try{p=api.addRelative(f,anchor,rel,name)}catch{flag(raw,'Check the parent links');return null}
  }else{
   p={id:crypto.randomUUID(),name:name||rel,sex:relationSex[rel]||'U',age:null,living:true,variant:'',risk:null,parents:[],diagnoses:[],draftAnchor:anchor.id,draftRelation:rel};f.people.push(p);
   flag(raw,'Place this relative on the correct branch',p);
  }
  return p;
 }
 function facts(p,body,raw,rel,qualifier=''){
  if(!p)return;
  const split=body.match(/^(.+?)\s+(?:and|then|but)\s+(.+)$/i);
  const containsSite=s=>new RegExp('\\b('+Object.keys(siteMap).join('|')+')\\b','i').test(s);
  if(split&&containsSite(split[1])&&containsSite(split[2])&&!/\b(no|possible|possibly|might|may|suspected|never|metastatic|uncertain|denies|without|not|negative)\b|\?/i.test(split[1])){
   facts(p,split[1],raw,rel,qualifier);facts(p,split[2],raw,rel,qualifier);return;
  }
  const strict=api.parseHistory('My '+(rel==='self'?'mother':rel)+' '+body.slice(0,11950));
  const mentioned=[...body.matchAll(new RegExp('\\b('+Object.keys(siteMap).join('|')+')\\b','gi'))];
  const uncertain=/\?|\b(possib\w*|potential|unsure|uncertain|think|maybe|may|could|might|suspect\w*|query|never|negative|denies|ruled out|screen\w*|tested|testing|metasta\w*|secondary|recurr\w*|risk|no|without|no evidence)\b/i.test(body+' '+qualifier);
  if(!uncertain&&/^(?:[,(]\s*)?(?:now\s+(?:aged?\s+)?|currently\s+(?:aged?\s+)?)(\d{1,3})\b/i.test(body)){
   const age=Number(body.match(/\d{1,3}/)[0]);if(age<=120&&p.age===null)p.age=age;
  }
  if(!uncertain&&/^(?:died|passed away|deceased)\b/i.test(body))p.living=false;
  const dx=[];
  if(strict.every(r=>r.rel&&r.kind==='unaffected')){
   if(!p.diagnoses.length)p.historyStatus='unaffected';else flag(raw,'Check conflicting cancer histories',p);
  }else if(!uncertain&&strict.every(r=>r.rel&&r.kind==='diagnosis'))dx.push(...strict);
  else if(!uncertain&&mentioned.length===1){
   const hit=mentioned[0],before=body.slice(0,hit.index),after=body.slice(hit.index+hit[0].length);
   const shorthand=/^[\s:,()\d–-]*$/.test(before)&&/^\s*(?:cancer|ca\b|carcinoma|@|dx\b|at\b|aged?\b|\(?\d{1,3}\)?\s*$|$)/i.test(after);
   if(/\b(?:had|has|got|developed|had a diagnosis of|diagnosed(?:\s+with)?|suffered from|treated for|died (?:of|from)|dx)\s*(?:an?\s+)?$/i.test(before)||shorthand){
    const exact=after.match(/^\s*(?:cancer|carcinoma|ca\b)?\s*(?:diagnosed\s*)?(?:at(?: age)?|aged?|@|dx(?: at)?|when (?:she|he|they|I) (?:was|were))\s*(\d{1,3})\b(?![.\d]|\s*[-–])/i);
    const age=exact&&Number(exact[1])<=120&&!/died|death/i.test(before)?Number(exact[1]):null;
    dx.push({site:siteMap[hit[0].toLowerCase()],age});
   }
  }
  for(const d of dx){
   if(p.age!==null&&d.age!==null&&d.age>p.age){flag(raw,'Check the diagnosis age',p);continue}
   if(!p.diagnoses.some(x=>x.site.toLowerCase()===d.site.toLowerCase()&&x.age===d.age)){
    p.diagnoses.push({site:d.site,age:d.age,source:'Family reported',ref:''});delete p.historyStatus;
   }
  }
  if((!strict.every(r=>r.rel)||uncertain&&!dx.length&&!strict.every(r=>r.kind==='unaffected'))&&(body.replace(/[\s,:()-]/g,'')||mentioned.length))flag(raw,dx.length?'Review remaining details in the source':'Review details for this person',p);
 }
 let previous=null,previousPossessive=false,side='';
 const parts=text.replace(/\b(mat|pat)\.(?=\s+(?:aunt|uncle|grand))/gi,'$1').split(/(?<!\d)\.(?!\w)|\.(?!\d)|[;\n]+|(?<=[!?])\s+/).filter(s=>s.trim());
 for(const part of parts){
  const raw=part.trim(),line=normaliseKin(raw);
  if(/^(?:maternal|paternal)(?:\s+(?:side|history|family))?\s*:?$/i.test(line)){side=line.split(/[\s:]/)[0].toLowerCase();continue}
  const explicitSide=line.match(/^(?:on (?:the |my )?)?(maternal|paternal)\s+(?:side|family)\b/i);
  const lineSide=explicitSide?explicitSide[1].toLowerCase():side;
  const hits=[...line.matchAll(kinPattern)].filter(h=>!(h[2].toLowerCase()==='i'&&!/\band\s+$/i.test(line.slice(0,h.index))&&/^\s+(?:think|believe|know|have|have got)\s+(?:my |an? |two |three |\d)/i.test(line.slice(h.index+1))));
  if(!hits.length){
   const names=f.people.filter(p=>!/^Unnamed |^(mother|father|sister|brother)$/i.test(p.name)&&line.toLowerCase().startsWith(p.name.toLowerCase()+' '));
   const p=names.length===1?names[0]:/^(she|he)\b/i.test(line)?previous:null;
   if(p)facts(p,line.replace(/^\S+\s*/,''),raw,'self');else flag(raw,'Keep as a source note');
   continue;
  }
  const prior=previous,repeatPossessive=previousPossessive;previous=null;previousPossessive=false;let lastInClause=null,childParent=null,excludedPartner=false;
  for(let j=0;j<hits.length;j++){
   const h=hits[j],prefix=line.slice(j?hits[j-1].index+hits[j-1][0].length:0,h.index);
   let body=line.slice(h.index+h[0].length,hits[j+1]?.index??line.length).replace(/[,\s]*(?:and|but|with)\s+(?:my|her|his|a|an)?\s*$/i,'').trim();
   if(/\b(?:no|never had|without|zero|no living|no known)\s*$/i.test(prefix)||/only\s*$/i.test(prefix)&&/^child$/i.test(h[2])){flag(raw,'Review the family structure');continue}
   let word=h[2].toLowerCase().replace(/auntie/,'aunt').replace(/s$/,'');
   let rel=informalKin[word]||word,anchor=base;
   if(/\b(?:half|step|adopted|adoptive)[ -]?$/i.test(prefix)||/^[- ]in[- ]law/i.test(body)){flag(raw,'Check the type of family relationship');continue}
   if(['partner','wife','husband'].includes(rel)){
    excludedPartner=true;lastInClause=null;continue;
   }
   if(['mother','father'].includes(rel)&&(/^(?:[:, ]*(?:is |was )?(?:unknown|unspecified|unidentified|not known|not recorded|not provided|not involved|not in (?:the )?picture))\b/i.test(body)||/\b(?:unknown|unspecified|unidentified)\s*$/i.test(prefix))){
    lastInClause=null;continue;
   }
   if(excludedPartner&&rel!=='self'&&!/\bmy\s*$/i.test(prefix)&&!/^\s*(?:[\p{Lu}][\p{Ll}’'-]+\s+)?and\s+(?:a|an|two|three|four|five|six|\d+)\s*$/u.test(prefix)){flag(raw,'Check the biological relationship');continue}
   excludedPartner=false;
   const lineage=h[1]?(/^m/i.test(h[1])?'maternal':'paternal'):lineSide;
   if(lineage&&['aunt','uncle','grandmother','grandfather'].includes(rel))rel=lineage+' '+rel;
   const owner=prefix.match(/([\p{L}’'-]+)['’]s\s*$/u);
   if(owner&&!/^patient$/i.test(owner[1])){
    const found=f.people.filter(q=>q.name.toLowerCase()===owner[1].toLowerCase());
    if(found.length===1)anchor=found[0];else if(lastInClause)anchor=lastInClause;else{flag(raw,'Check whose relative is described');continue}
   }else if(/\b(?:his|her)\s*$/i.test(prefix)){
    if(lastInClause)anchor=lastInClause;
    else if(!repeatPossessive&&prior&&prior.id!==base.id&&((/her\s*$/i.test(prefix)&&prior.sex==='F')||(/his\s*$/i.test(prefix)&&prior.sex==='M')))anchor=prior;
    previousPossessive=true;
   }else if(lastInClause&&/\b(?:has|had|with)\s+(?:an?\s+|one\s+|two\s+|three\s+|four\s+|\d+\s+)?$/i.test(prefix))anchor=lastInClause;
   if(['child','daughter','son'].includes(rel)){
    const subject=prefix.match(/^([\p{L}’'-]+)\s+(?:has|had)\s+/iu);
    if(subject){const named=f.people.filter(q=>q.name.toLowerCase()===subject[1].toLowerCase());if(named.length===1)anchor=named[0];else if(/^(she|he)$/i.test(subject[1])&&prior)anchor=prior;else if(!/^(she|he|patient|proband)$/i.test(subject[1])){flag(raw,'Check whose child is described');continue}}
    if(childParent&&/^(?:[\p{L}’'-]+\s*)?[, :–-]*\b(?:and\s+)?(?:a|an|one|two|three|four|five|six|\d+)?\s*$/iu.test(prefix)&&!owner)anchor=childParent;
    childParent=anchor;
   }
   const countMatch=prefix.match(/\b(one|two|three|four|five|six|\d+)\s*$/i);
   const plural=/s$|^children$/i.test(h[2]);
   const count=plural&&countMatch?(quantity[countMatch[1].toLowerCase()]||Number(countMatch[1])):1;
   if(plural&&/^(?:children|siblings)$/i.test(h[2])&&hits.slice(j+1).some(x=>/^(?:son|daughter|sister|brother)s?$/i.test(x[2])))continue;
   if(plural&&(!countMatch||count<1||count>12)){flag(raw,'Check the number of relatives');continue}
   let name='';
   body=body.replace(/^[:–-]\s*/,'');
   const n=body.match(/^(?:called\s+|named\s+|[,(]\s*)?([\p{Lu}][\p{L}’'-]+)\b/u);
   if(n&&!Object.hasOwn(siteMap,n[1].toLowerCase())&&!/^(had|has|was|aged?|dx|cancer|brca\w*|diagnosed|no|unknown|died|alive|healthy|unaffected)$/i.test(n[1])){name=n[1].replace(/['’]s$/,'');body=body.slice(n[0].length).replace(/^[), ]+/,'')}
   if(!name&&j===0){
    const lead=prefix.match(/^([\p{Lu}][\p{Ll}’'-]+)(?:,?\s+(?:is|was))?[, ]+(?:my|the patient's)\s*$/u);
    if(lead)name=lead[1];
   }
   const groupCount=count>1;
   const moreNames=groupCount&&name?Array.from(body.matchAll(/(?:^|,\s*|\band\s+)([\p{Lu}][\p{Ll}’'-]+)\b/gu),x=>x[1]):[];
   const names=groupCount?[name,...moreNames].filter(Boolean):[name];
   for(let k=0;k<count;k++){
    const p=identify(anchor,rel,names[k]||'',groupCount,raw);
    if(!groupCount)facts(p,body,raw,rel,prefix.match(/(?:think|possible|suspect|maybe|unclear|query|not sure|no history)[^,;:.]{0,30}$/i)?.[0]||'');
    else if(body)flag(raw,'Assign individual details to each relative');
    if(!groupCount){lastInClause=p;if(hits.length===1)previous=p;}
   }
  }
 }
 if(f.people.length>250||draft.pending.length>250)throw Error('Split this history into shorter notes.');
 f.historyDrafts.push(draft);
 return {family:f,created:f.people.length-initial,pending:draft.pending.length};
}
if(typeof module!=='undefined')module.exports={draftHistory};
