async function checkSession(){
  if(document.hidden)return;
  try{
    const response=await fetch('/api/account',{cache:'no-store'});
    if(response.ok && !(await response.json()).email)location.reload();
  }catch{}
}
window.addEventListener('pageshow',event=>{if(event.persisted)checkSession()});
document.addEventListener('visibilitychange',checkSession);
const sessionEvents=typeof BroadcastChannel==='function'?new BroadcastChannel('openallele-session'):null;
sessionEvents?.addEventListener('message',event=>{if(event.data==='signed-out')location.reload()});
