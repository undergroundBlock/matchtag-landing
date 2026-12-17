(() => {
 if (navigator.globalPrivacyControl || navigator.doNotTrack==='1') return;
 const emit=(kind)=>{
  try {
   if (!navigator.sendBeacon || !navigator.sendBeacon('/api/metrics',kind)) {
    fetch('/api/metrics',{method:'POST',body:kind,credentials:'omit',keepalive:true}).catch(()=>{});
   }
  }catch{}
 };
 let seen=false;
 const view=()=>{if(!seen && document.visibilityState==='visible'){seen=true;emit('view');}};
 document.addEventListener('visibilitychange',view);
 for (const a of document.querySelectorAll('a[href="https://t.me/MatchTagBot"]')){
  a.addEventListener('click',e=>{if(e.isTrusted)emit('click');});
  a.addEventListener('auxclick',e=>{if(e.isTrusted && e.button===1)emit('click');});
 }
 view();
})();
