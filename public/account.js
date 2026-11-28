'use strict';
function configureAccount(email){
 const open=$('accountButton'),dialog=$('accountDialog'),fields=$('accountFields'),title=$('accountTitle'),message=$('accountMessage'),submit=$('accountSubmit');
 open.hidden=false;open.textContent=email?'Account':'Sign in';
 if(email)document.querySelector('.foot span').textContent='Fictional cases only · Trees are saved to your account.';
 let stage='email',address='',busy=false,copy=false;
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
  if(stage==='code'){
   title.textContent='Check your email';fields.innerHTML='<p>Enter the eight-digit code sent to '+esc(address)+'. It expires in 10 minutes.</p><label for="loginCode">Email code</label><input id="loginCode" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" required><button type="button" id="changeAddress">Change email or resend</button>';
   act('changeAddress',()=>{if(!busy){stage='email';form()}});submit.textContent='Verify and sign in';$('loginCode').focus();return;
  }
  title.textContent='Sign in or create an account';fields.innerHTML='<p>Save family trees to your account and reopen them on another device.</p>'+input('loginEmail','Email address',address,'email','required maxlength="254" autocomplete="email"')+'<label class="copy-guest"><input type="checkbox" id="copyGuest">Copy this browser’s saved trees when creating a new account. Returning users open their existing trees.</label>';
  $('copyGuest').checked=copy;submit.textContent='Send email code';
 }
 open.onclick=async()=>{
  if(flushing||pending||blocked){$('notice').textContent='Resolve pending saves before switching accounts.';return}
  stage=email?'logout':'email';submit.disabled=false;form();dialog.showModal();
  if(!email){
   const status=await fetch('/api/account',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
   if(dialog.open&&stage==='email'&&status&&!status.emailEnabled){submit.disabled=true;message.textContent='Email sign-in is awaiting sender configuration. The guest workspace is available.'}
  }
 };
 $('accountCancel').onclick=()=>dialog.close();
 $('accountForm').onsubmit=async event=>{
  event.preventDefault();if(busy)return;
  if(flushing||pending||blocked){message.textContent='Resolve pending saves before switching accounts.';return}
  setBusy(true);message.textContent='Please wait…';
  try{
   if(stage==='logout'){await post('logout',{});location.reload();return}
   if(stage==='email'){address=val('loginEmail').toLowerCase();copy=$('copyGuest').checked;await post('code',{email:address});stage='code';form()}
   else{await post('verify',{code:val('loginCode'),copyGuest:copy});location.reload()}
  }catch(err){message.textContent=err.message}finally{setBusy(false)}
 };
}
