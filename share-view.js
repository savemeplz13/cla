(() => {
 'use strict';
 const $=id=>document.getElementById(id), token=location.hash.slice(1);
 const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const parse=s=>new Date(s+'T00:00:00'), time=(t,d)=>{const o=t.overrides.find(x=>x.date===d)||t;return o.clockIn&&o.clockOut?o.clockIn+' – '+o.clockOut+(o.clockOut<o.clockIn?'（跨日）':''):'時間未設定'};
 let events=[],view=new Date(),ready=false,busy=false,revoked=false,lastData='';
 function detail(e,d){$('detailTitle').textContent=e.title;$('detailDate').textContent=d;$('detailTime').textContent=time(e,d);$('details').showModal()}
 $('detailClose').onclick=()=>$('details').close();
 function render(){
  const y=view.getFullYear(),m=view.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay()),lo=date(first),hi=date(new Date(y,m+1,0));
  $('month').textContent=y+' / '+String(m+1).padStart(2,'0');$('grid').replaceChildren();$('list').replaceChildren();
  let shifts=0;
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const s=date(d),inside=d.getMonth()===m,cell=document.createElement('div'),num=document.createElement('span');
    cell.className='day'+(inside?'':' out')+(s===date(new Date())?' today':'');num.className='num';num.textContent=d.getDate();cell.append(num);
    if(inside){for(const e of events){if(e.startDate>s||e.endDate<s)continue;const b=document.createElement('button');b.type='button';b.className='event';b.textContent=e.title;b.title=e.title+' '+time(e,s);b.onclick=()=>detail(e,s);cell.append(b);
      const row=document.createElement('div'),left=document.createElement('div'),name=document.createElement('strong'),day=document.createElement('div'),t=document.createElement('span');row.className='shift';day.className='muted';name.textContent=e.title;day.textContent=s;t.textContent=time(e,s);left.append(name,day);row.append(left,t);$('list').append(row);shifts++;
    }}
    $('grid').append(cell);
  }
  if(!shifts){const p=document.createElement('p');p.className='muted';p.textContent='本月沒有工作。';$('list').append(p)}
 }
 async function refresh(){
   if(busy||revoked)return;
   if(!/^[a-f0-9]{64}$/.test(token)){ $('status').textContent='分享連結不正確。';return }
   if(!navigator.onLine){$('status').textContent=ready?'目前離線，顯示上次讀取內容。':'需要網路連線才能查看分享。';return}
   busy=true;$('refresh').disabled=true;
   try{
     const res=await fetch('./api/share/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({readToken:token}),cache:'no-store',signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined});
     if(res.status===404){revoked=true;events=[];lastData='';$('calendar').hidden=true;$('grid').replaceChildren();$('list').replaceChildren();$('details').close();$('status').textContent='分享連結不存在或已撤銷。';return}
     if(!res.ok)throw new Error('network');
     const data=await res.json();if(!Array.isArray(data.events))throw new Error('data');
     const next=JSON.stringify(data.events);
     if(!ready&&data.events.length){const today=date(new Date());const first=data.events.filter(x=>x.endDate>=today).sort((a,b)=>a.startDate.localeCompare(b.startDate))[0]||data.events.slice().sort((a,b)=>b.endDate.localeCompare(a.endDate))[0];if(first&&!(first.startDate<=today&&first.endDate>=today))view=parse(first.startDate)}
     if(!ready||lastData!==next){events=data.events;lastData=next;render()}
     ready=true;$('calendar').hidden=false;$('status').textContent='已同步 · '+new Date(data.updatedAt).toLocaleString('zh-TW')+'（每 30 秒更新）';
   }catch{$('status').textContent=ready?'同步失敗，顯示上次讀取內容。':'暫時無法讀取共享行事曆，請稍後再試。'}finally{busy=false;$('refresh').disabled=revoked}
 }
 $('prev').onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()-1,1);render()};$('next').onclick=()=>{view=new Date(view.getFullYear(),view.getMonth()+1,1);render()};$('today').onclick=()=>{view=new Date();render()};
 $('refresh').onclick=refresh;addEventListener('online',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});setInterval(()=>{if(!document.hidden)refresh()},30000);refresh();
})();
