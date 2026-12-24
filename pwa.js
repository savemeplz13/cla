(() => {
  if(!('serviceWorker'in navigator))return;
  let reg,waiting=false,reloading=false,activated=false,lastCheck=0;
  const banner=document.getElementById('updateBanner'),button=document.getElementById('applyUpdate'),message=document.getElementById('updateMessage');
  const safe=()=>!document.querySelector('dialog[open]')&&(typeof dragging==='undefined'||!dragging);
  const notify=()=>{
    if(banner){banner.hidden=false;message.textContent=safe()?'有新版本，準備更新。':'新版本已就緒，完成編輯後更新';button.disabled=!safe()}
  };
  function apply(){
    if(!safe()||document.hidden||reloading){notify();return}
    if(activated){reloading=true;location.reload();return}
    if(reg?.waiting){waiting=true;reg.waiting.postMessage({type:'CLA_ACTIVATE'})}
  }
  function found(worker){
    if(!worker)return;
    const changed=()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller){waiting=true;notify();apply()}};
    worker.addEventListener('statechange',changed);changed();
  }
  const existing=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    // First install claims the current page; existing installations reload only
    // once their unsaved editor is closed.
    if(!existing&&!waiting)return;
    activated=true;notify();apply();
  });
  async function check(){
    if(!reg||!navigator.onLine||Date.now()-lastCheck<5000)return;
    lastCheck=Date.now();try{await reg.update();if(reg.waiting){waiting=true;notify();apply()}}catch{}
  }
  if(button)button.onclick=apply;
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{reg=r;r.addEventListener('updatefound',()=>found(r.installing));found(r.installing);if(r.waiting){waiting=true;notify();apply()}check()}).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(waiting||activated)apply();check()}});
  addEventListener('online',check);addEventListener('pageshow',check);
  setInterval(()=>{if(!document.hidden){if(waiting||activated)apply();check()}},30000);
  // Dialog closing or pointer completion unblocks an already-detected update.
  document.addEventListener('close',()=>{if(waiting||activated)setTimeout(apply,0)},true);
  document.addEventListener('pointerup',()=>{if(waiting||activated)setTimeout(apply,0)});
})();
