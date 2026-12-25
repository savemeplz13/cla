(() => {
  'use strict';
  const $=id=>document.getElementById(id), storageKey='fw_share_v1', taskKey='fw_calendar_v1';
  const dialog=$('shareDialog'), status=$('shareStatus');
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
  let busy=false,dirty=false,error='', timer, lastCheck=0;
  function load(){try{let s=JSON.parse(localStorage.getItem(storageKey));return valid(s?.readToken)&&valid(s?.writeToken)?s:null}catch{return null}}
  function save(s){if(s)localStorage.setItem(storageKey,JSON.stringify(s));else localStorage.removeItem(storageKey)}
  // Only these explicitly selected fields leave the local device.
  const prefKey='fw_share_fields_v1';
  function prefs(){
    try{
      const raw=localStorage.getItem(prefKey);
      if(raw===null)return {title:true,time:true};
      const p=JSON.parse(raw);
      return {title:p.title===true,time:p.time===true};
    }catch{return {title:false,time:false}}
  }
  for(const id of ['showTitle','showTime'])$(id).onchange=()=>{
    try{
      localStorage.setItem(prefKey,JSON.stringify({title:$('showTitle').checked,time:$('showTime').checked}));
      if(load())sync();else render();
    }catch{error='設定無法儲存';render()}
  };
  function payload(){
    const fields=prefs();
    let ts=JSON.parse(localStorage.getItem(taskKey)||'[]');
    if(!Array.isArray(ts))throw new Error('invalid_local_data');
    return ts.map(t=>({title:fields.title?String(t.title||'工作'):'工作',startDate:t.startDate,endDate:t.endDate,clockIn:fields.time?t.clockIn||'':'',clockOut:fields.time?t.clockOut||'':'',
      overrides:!fields.time?[]:Object.entries(t.overrides||{}).filter(([d,o])=>d>=t.startDate&&d<=t.endDate&&o&&(Object.hasOwn(o,'clockIn')||Object.hasOwn(o,'clockOut'))).map(([d,o])=>({date:d,clockIn:o.clockIn??t.clockIn??'',clockOut:o.clockOut??t.clockOut??''}))
    }));
  }
  async function signature(s){const a=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('')}
  const shareURL=s=>new URL('./share#'+s.readToken,location.href).href;
  async function api(action,data){
    const r=await fetch('./api/share/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||!j.ok){const e=new Error(j.error||'network');e.status=r.status;throw e}return j;
  }
  function report(e){
    if(!navigator.onLine)return '目前離線，重新連線後會重試。';
    if(e?.status===404)return '分享連結不存在，請撤銷後重新開啟。';
    if(e?.status===429)return '建立次數已達上限，請稍後再試。';
    if(e?.message==='invalid_events')return '資料格式或分享容量超過限制，請先檢查行程。';
    if(e?.message==='conflict')return '連結衝突，請重新建立。';
    return '暫時無法連線或同步，將自動重試。';
  }
  function render(){
    const s=load(), active=!!s?.created;
    const fields=prefs();
    $('showTitle').checked=fields.title;$('showTime').checked=fields.time;
    $('showTitle').disabled=busy;$('showTime').disabled=busy;
    $('accessState').textContent=s?(error?'同步未完成，舊內容可能仍可查看':active?'已授權 1 條唯讀連結，可隨時撤銷':'等待建立分享'):'尚未授權分享';
    $('shareLinkBox').hidden=!active;$('shareStart').hidden=!!s;
    $('shareRetry').hidden=!s;$('shareRevoke').hidden=!s;
    $('shareRetry').disabled=busy;$('shareRevoke').disabled=busy;$('shareStart').disabled=busy;
    $('shareNative').hidden=!navigator.share;
    $('shareUrl').value=active?shareURL(s):'';
    status.textContent=busy?'正在同步…':error||(s?.pending?'同步尚未完成，舊內容可能仍公開。':'')||(!s?'尚未開啟分享':active?(s.updatedAt?'分享已啟用 · '+new Date(s.updatedAt).toLocaleString('zh-TW'):'分享已啟用'):'等待建立分享');
  }
  async function syncCore(force=false){
    let s=load();
    if(!s)return;
    if(!navigator.onLine){error='離線中，舊內容可能仍公開。連線後會重試。';return}
    const events=payload(),sig=await signature(JSON.stringify(events));
    // No D1 write when a salary-only edit leaves public fields unchanged.
    if(s.created&&s.published===sig&&!force&&!s.pending){error='';return}
    try {
      if(load()?.readToken!==s.readToken)return;
      save({...s,pending:true});
      const j=await api(s.created?'update':'create',{readToken:s.readToken,writeToken:s.writeToken,events});
      const fresh=load();
      if(fresh?.readToken===s.readToken)save({...fresh,created:true,pending:false,published:sig,updatedAt:j.updatedAt});
      error='';
    } catch(e){error=report(e)}
  }
  async function sync(force=false){
    if(busy){dirty=true;return}
    if(!load())return;
    busy=true;render();
    try{
      // Serialize two same-origin owner tabs where Web Locks is available.
      if(navigator.locks)await navigator.locks.request('cla-share-sync',()=>syncCore(force));
      else await syncCore(force);
    }catch(e){error=report(e)}finally{busy=false;lastCheck=Date.now();render();if(dirty){dirty=false;schedule()}}
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>sync(),500)}
  window.claShare={onChange:schedule};
  $('shareOpen').onclick=()=>{render();dialog.showModal()};
  $('shareClose').onclick=()=>dialog.close();
  $('shareStart').onclick=async()=>{
    if(load()||busy)return;
    const fields=prefs();
    if(!confirm('確認公開所有工作日期'+(fields.title?'、名稱':'')+(fields.time?'、上下班時間':'')+'？持有連結的人都能查看。'))return;
    try{save({readToken:token(),writeToken:token(),created:false});error='';await sync(true)}catch(e){error='無法建立分享，請確認本機儲存可用。';render()}
  };
  $('shareRetry').onclick=()=>sync(true);
  $('shareRevoke').onclick=async()=>{
    if(busy)return;const s=load();if(!s)return;
    if(!confirm('撤銷後，原分享連結將無法再查看。確定撤銷？'))return;
    busy=true;render();
    try{
      const revoke=async()=>{try{await api('revoke',{readToken:s.readToken,writeToken:s.writeToken})}catch(e){if(e.status!==404)throw e}if(load()?.readToken===s.readToken)save(null)};
      if(navigator.locks)await navigator.locks.request('cla-share-sync',revoke);else await revoke();
      error='已撤銷分享';
    }catch(e){error='無法撤銷，連結可能仍有效。'+report(e)}finally{busy=false;render()}
  };
  $('shareCopy').onclick=async()=>{let s=load();if(!s?.created)return;try{await navigator.clipboard.writeText(shareURL(s));status.textContent='已複製連結'}catch{$('shareUrl').focus();$('shareUrl').select();status.textContent='請長按或使用複製指令複製連結。'}};
  $('shareNative').onclick=async()=>{const s=load();if(s?.created&&navigator.share)try{await navigator.share({title:'工作行事曆',url:shareURL(s)})}catch{}};
  $('sharePreview').onclick=()=>{let s=load();if(s?.created)window.open(shareURL(s),'_blank','noopener,noreferrer')};
  addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
  addEventListener('storage',e=>{if(e.key===prefKey){render();schedule()}if(e.key===taskKey)schedule();if(e.key===storageKey)render()});
  setInterval(()=>{if(!document.hidden&&Date.now()-lastCheck>25000)sync()},30000);
  if(load())sync();render();
})();
