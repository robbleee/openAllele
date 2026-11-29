'use strict';
function configureAccount(email){
 const open=$('accountButton'),dialog=$('accountDialog'),fields=$('accountFields'),title=$('accountTitle'),message=$('accountMessage'),submit=$('accountSubmit');
 $('canriskExample').hidden=!email;
 open.hidden=false;open.textContent=email?'Account':'Sign in';
 if(email)document.querySelector('.foot span').textContent='Fictional cases only · Trees are saved to your account.';
 let stage='login',address='',busy=false,copy=false;
 const setBusy=value=>{busy=value;submit.disabled=value;$('accountCancel').disabled=value};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
 async function post(action,data){
  const res=await fetch('/api/account/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const r=await res.json();if(!res.ok)throw Error(r.error||'Please try again.');
 }
 function form(){
  message.textContent='';submit.hidden=false;
  if(stage==='logout'){
   title.textContent='Your account';fields.textContent='Signed in as '+email+'. Your trees will be here when you sign in again.';submit.textContent='Sign out';return;
  }
  const register=stage==='register';
  title.textContent=register?'Create an account':'Sign in to Kinfield';
  fields.innerHTML=input('loginEmail','Email address',address,'email','required maxlength="254" autocomplete="email"')+
   input('accountPassword',register?'Password (at least 15 characters)':'Password','','password','required maxlength="256" autocomplete="'+(register?'new-password':'current-password')+'" '+(register?'minlength="15"':''))+
   (register?'<label class="copy-guest"><input type="checkbox" id="copyGuest">Copy this browser’s saved trees into my new account</label>':'')+
   '<button type="button" id="switchAccount">'+(register?'Already registered? Sign in':'New here? Create an account')+'</button>';
  if(register)$('copyGuest').checked=copy;
  submit.textContent=register?'Create account':'Sign in';
  act('switchAccount',()=>{if(!busy){address=val('loginEmail');if(register)copy=$('copyGuest').checked;stage=register?'login':'register';form()}});
 }
 open.onclick=()=>{
  if(flushing||pending||blocked){$('notice').textContent='Resolve pending saves before switching accounts.';return}
  stage=email?'logout':'login';submit.disabled=false;form();dialog.showModal();
 };
 $('accountCancel').onclick=()=>dialog.close();
 $('accountForm').onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  if(flushing||pending||blocked){message.textContent='Resolve pending saves before switching accounts.';return}
  setBusy(true);message.textContent='Please wait…';
  try{
   if(stage==='logout'){await post('logout',{});location.reload();return}
   const register=stage==='register';
   await post(stage,{email:val('loginEmail'),password:$('accountPassword').value,copyGuest:register&&$('copyGuest').checked});
   location.reload();
  }catch(err){message.textContent=err.message}finally{setBusy(false)}
 };
}
