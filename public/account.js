'use strict';
async function aiRequestNotice(){
 if(!accountEmail)return 'Sign in to use AI assistance.';
 try{
  const response=await fetch('/api/account/ai-request',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(response.ok)return '';
  const result=await response.json();
  if(result.error)return result.error;
 }catch{}
 return 'Could not check AI availability. Try again shortly.';
}

function configureAccount(email){
 const dialog=$('accountDialog'),fields=$('accountFields'),title=$('accountTitle');
 const message=$('accountMessage'),submit=$('accountSubmit'),modes=$('accountModes');
 const modeButtons=[...modes.querySelectorAll('[data-mode]')];
 $('canriskExample').hidden=!email;
 $('accountButton').hidden=false;
 $('accountButton').textContent=email?'Account':'Sign in';
 $('registerButton').hidden=!!email;
 let confirmed=false;
 if(email)document.querySelector('.foot span').textContent='Fictional cases only · Trees are saved to your account.';
 let stage='login',address='',busy=false,copy=false;
 function setBusy(value){
  busy=value;submit.disabled=value;$('accountCancel').disabled=value;
  for(const button of modeButtons)button.disabled=value;
 }
 function form(){
  message.textContent='';modes.hidden=stage==='logout';
  if(stage==='logout'){
   title.textContent='Your account';fields.textContent='Signed in as '+email;submit.textContent='Sign out';
   const status=document.createElement('p');status.textContent=confirmed?'Email address confirmed.':'Email address unconfirmed.';fields.append(status);
   if(!confirmed){
    const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Confirm email address';
    confirm.onclick=()=>{stage='confirmation';form()};fields.append(confirm);
   }
   return;
  }
  if(stage==='confirmation'){
   modes.hidden=true;title.textContent='Confirm your email address';submit.textContent='Confirm email';
   fields.textContent='Use an eight-digit confirmation code from the inbox for '+email+'.';
   fields.insertAdjacentHTML('beforeend',input('emailCode','Confirmation code','','text','required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8"'));
   const resend=document.createElement('button');resend.type='button';resend.textContent='Send confirmation code';fields.append(resend);
   resend.onclick=async()=>{
    if(busy)return;setBusy(true);resend.disabled=true;
    try{
     const result=await accountRequest('confirmation/send',{});
     if(result.confirmed){confirmed=true;stage='logout';form()}
     else{message.textContent='A new code was sent to '+email+'. It expires in 10 minutes.';$('emailCode').focus()}
    }catch(err){message.textContent=err.message}finally{setBusy(false);resend.disabled=false}
   };return;
  }
  const register=stage==='register';
  title.textContent=register?'Create your openAllele account':'Sign in to openAllele';
  for(const button of modeButtons)button.setAttribute('aria-pressed',String(button.dataset.mode===stage));
  fields.innerHTML=input('loginEmail','Email address',address,'email','name="email" required maxlength="254" autocomplete="username" autocapitalize="none"')+
   input('accountPassword',register?'Create a password':'Password','','password','name="password" required maxlength="256" autocomplete="'+(register?'new-password':'current-password')+'" '+(register?'minlength="15" aria-describedby="passwordHint"':''))+
   (register?'<p id="passwordHint" class="account-hint">Use at least 15 characters.</p>'+
    input('confirmPassword','Confirm password','','password','name="confirmPassword" required maxlength="256" autocomplete="new-password"')+
    '<label class="copy-guest"><input type="checkbox" id="copyGuest">Copy this browser’s saved trees into my new account</label>':'')+
   '<p class="account-hint">You’ll stay signed in on this browser for 30 days unless you sign out.</p>';
  if(register){
   $('copyGuest').checked=copy;
   const confirm=$('confirmPassword');
   function checkMatch(){confirm.setCustomValidity(confirm.value&&confirm.value!==$('accountPassword').value?'Enter the same password in both fields.':'')}
   $('accountPassword').oninput=checkMatch;confirm.oninput=checkMatch;
  }
  submit.textContent=register?'Create account':'Sign in';
 }
 for(const button of modeButtons)button.onclick=()=>{
  if(busy||stage===button.dataset.mode)return;
  address=$('loginEmail').value;if(stage==='register')copy=$('copyGuest').checked;
  stage=button.dataset.mode;form();$('loginEmail').focus();
 };
 function open(next){
  if(flushing||pending||blocked){$('notice').textContent='Resolve pending saves before switching accounts.';return}
  stage=next;form();dialog.showModal();
  if(stage==='confirmation')$('emailCode').focus();
  else if(stage!=='logout')$('loginEmail').focus();
  else fetch('/api/account',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
   if(data?.email===email&&stage==='logout'&&dialog.open){confirmed=data.emailConfirmed;form()}
  }).catch(()=>{});

 }
 $('accountButton').onclick=()=>open(email?'logout':'login');
 $('registerButton').onclick=()=>open('register');
 $('accountCancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>fields.replaceChildren());
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
 const page=new URL(location.href);
 const requestedMode=page.searchParams.get('account');
 if(requestedMode==='login'||requestedMode==='register'){
  page.searchParams.delete('account');history.replaceState(null,'',page);
  if(!email&&!page.searchParams.has('confirmEmail'))open(requestedMode);
 }
 const registration=page.searchParams.get('confirmEmail');
 if(registration){
  page.searchParams.delete('confirmEmail');history.replaceState(null,'',page);
  if(email){
   open('confirmation');
   message.textContent=registration==='sent'?'Your account is ready and you’re signed in.':'Your account is ready. Email delivery was unavailable. Select Send confirmation code to try again.';
  }
 }
 async function accountRequest(action,body){
  const res=await fetch('/api/account/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await res.json();if(!res.ok)throw Error(result.error||'Please try again.');
  return result;
 }
 $('accountForm').onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  if(flushing||pending||blocked){message.textContent='Resolve pending saves before switching accounts.';return}
  if(stage==='confirmation'){
   setBusy(true);
   try{
    await accountRequest('confirmation/check',{code:$('emailCode').value});
    confirmed=true;stage='logout';form();
   }catch(err){message.textContent=err.message}finally{setBusy(false)}
   return;
  }
  const register=stage==='register';
  if(register&&$('accountPassword').value!==$('confirmPassword').value){
   message.textContent='Enter the same password in both fields.';$('confirmPassword').focus();return;
  }
  const body=stage==='logout'?{}:{email:val('loginEmail'),password:$('accountPassword').value,copyGuest:register&&$('copyGuest').checked};
  setBusy(true);message.textContent=register?'Creating your account…':stage==='login'?'Signing in…':'Signing out…';
  try{
   const result=await accountRequest(stage,body);
   if(register){
    const next=new URL(location.href);next.searchParams.set('confirmEmail',result.confirmation||'unavailable');
    location.replace(next);return;
   }
   if(stage==='logout')sessionEvents?.postMessage('signed-out');
   location.reload();
  }catch(err){message.textContent=err.message;setBusy(false)}
 };
}
