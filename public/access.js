const form=document.querySelector('#access-form');
const message=document.querySelector('#access-message');
form.addEventListener('submit', async event=>{
  event.preventDefault();
  const fields=form.elements;
  const register=form.dataset.mode==='register';
  if(register && fields.password.value!==fields.confirm.value){
    message.textContent='Enter the same password twice.';
    fields.confirm.focus();
    return;
  }
  const button=form.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  message.textContent='';
  try{
    const response=await fetch('/api/account/'+form.dataset.mode,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email:fields.email.value,password:fields.password.value,copyGuest:!!fields.copyGuest?.checked})
    });
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'Please try again.');
    const next=new URL(location.href);
    next.searchParams.delete('account');
    if(register){
      if(next.pathname==='/walkthrough')next.pathname='/app';
      next.searchParams.set('confirmEmail',result.confirmation||'unavailable');
    }
    location.replace(next);
  }catch(error){message.textContent=error.message;button.disabled=false}
});
