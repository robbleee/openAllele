'use strict';
function configureAccount(email){
 const dialog=$('accountDialog'),fields=$('accountFields'),title=$('accountTitle');
 const message=$('accountMessage'),submit=$('accountSubmit'),modes=$('accountModes');
 const modeButtons=[...modes.querySelectorAll('[data-mode]')];
 $('canriskExample').hidden=!email;
 $('accountButton').hidden=false;
 $('accountButton').textContent=email?'Account':'Sign in';
 $('registerButton').hidden=!!email;
 if(email)document.querySelector('.foot span').textContent='Fictional cases only · Trees are saved to your account.';
 let stage='login',address='',busy=false,copy=false;
 function setBusy(value){
  busy=value;submit.disabled=value;$('accountCancel').disabled=value;
  for(const button of modeButtons)button.disabled=value;
 }
 function form(){
  message.textContent='';modes.hidden=stage==='logout';
  if(stage==='logout'){
   title.textContent='Your account';fields.textContent='Signed in as '+email;submit.textContent='Sign out';return;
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
  stage=next;form();dialog.showModal();if(stage!=='logout')$('loginEmail').focus();
 }
 $('accountButton').onclick=()=>open(email?'logout':'login');
 $('registerButton').onclick=()=>open('register');
 $('accountCancel').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>fields.replaceChildren());
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
 $('accountForm').onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  if(flushing||pending||blocked){message.textContent='Resolve pending saves before switching accounts.';return}
  const register=stage==='register';
  if(register&&$('accountPassword').value!==$('confirmPassword').value){
   message.textContent='Enter the same password in both fields.';$('confirmPassword').focus();return;
  }
  const body=stage==='logout'?{}:{email:val('loginEmail'),password:$('accountPassword').value,copyGuest:register&&$('copyGuest').checked};
  setBusy(true);message.textContent=register?'Creating your account…':stage==='login'?'Signing in…':'Signing out…';
  try{
   const res=await fetch('/api/account/'+stage,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(!res.ok){const result=await res.json();throw Error(result.error||'Please try again.')}
   location.reload();
  }catch(err){message.textContent=err.message;setBusy(false)}
 };
}
