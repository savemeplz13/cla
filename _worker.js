// Cloudflare Pages advanced-mode Worker. Only /api/* routes invoke this Worker.
const MAX_BYTES = 250_000;
const TOKEN = /^[a-f0-9]{64}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow'
};
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
const hex = b => Array.from(new Uint8Array(b), n=>n.toString(16).padStart(2,'0')).join('');
const hash = async s => hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
function validDate(s){return typeof s==='string' && DATE.test(s) && s>='1900-01-01' && s<='9999-12-31' && !Number.isNaN(Date.parse(s)) && new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function time(s){if(s==='')return '';if(typeof s==='string'&&TIME.test(s))return s;throw new Error('time')}
export function sanitizeEvents(events) {
  if(!Array.isArray(events)||events.length>2000)throw new Error('events');
  return events.map(e=>{
    if(!e||typeof e.title!=='string'||!e.title.trim()||e.title.length>100||!validDate(e.startDate)||!validDate(e.endDate)||e.startDate>e.endDate)throw new Error('event');
    const clockIn=time(e.clockIn),clockOut=time(e.clockOut);
    if(!Array.isArray(e.overrides)||e.overrides.length>1000)throw new Error('overrides');
    const overrides=e.overrides.map(o=>{
      if(!o||!validDate(o.date)||o.date<e.startDate||o.date>e.endDate)throw new Error('override');
      return {date:o.date,clockIn:time(o.clockIn),clockOut:time(o.clockOut)};
    });
    return {title:e.title.trim(),startDate:e.startDate,endDate:e.endDate,clockIn,clockOut,overrides};
  });
}
async function readBody(request){
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new Error('type');
  if(Number(request.headers.get('content-length'))>MAX_BYTES)throw new Error('size');
  if(!request.body)throw new Error('body');
  const reader=request.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES){await reader.cancel();throw new Error('size')}chunks.push(value)}}finally{reader.releaseLock()}
  const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.length}
  return JSON.parse(new TextDecoder().decode(body));
}
async function creationAllowed(request,env,db){
  // HMAC hides the requesting address; no raw IP is stored. Daily per-network
  // limit mitigates accidental/repeated creation. A separate global limit
  // bounds daily creations even if requests originate from many networks.
  const day=new Date().toISOString().slice(0,10);
  let bucket='global:'+day, cap=1500;
  if(env.RATE_LIMIT_SECRET){
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.RATE_LIMIT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const ip=request.headers.get('CF-Connecting-IP')||'unknown';
    const sig=hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(day+'|'+ip)));
    const r=await db.prepare('INSERT INTO share_create_limits(bucket,day,count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<20 RETURNING count').bind('ip:'+sig,day).first();
    if(!r)return false;
  }
  const r=await db.prepare('INSERT INTO share_create_limits(bucket,day,count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<? RETURNING count').bind(bucket,day,cap).first();
  // Remove stale rate-limit records, not calendar records.
  if(r&&r.count===1)await db.prepare('DELETE FROM share_create_limits WHERE day<?').bind(day).run();
  return !!r;
}
export default {
  async fetch(request,env){
    const url=new URL(request.url), path=url.pathname;
    if(!path.startsWith('/api/'))return env.ASSETS.fetch(request);
    if(request.method!=='POST')return json({error:'method_not_allowed'},405);
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return json({error:'forbidden'},403);
    const action=path.split('/').slice(1).join('/');
    if(!['api/share/create','api/share/update','api/share/read','api/share/revoke'].includes(action))return json({error:'not_found'},404);
    if(!env.DB)return json({error:'database_unavailable'},503);
    let data;try{data=await readBody(request)}catch(e){return json({error:'invalid_request'},400)}
    if(!data||typeof data.readToken!=='string'||!TOKEN.test(data.readToken))return json({error:'invalid_request'},400);
    const write=action!=='api/share/read';
    if(write&&(typeof data.writeToken!=='string'||!TOKEN.test(data.writeToken)||data.writeToken===data.readToken))return json({error:'invalid_request'},400);
    let events;
    if(action.endsWith('/create')||action.endsWith('/update')){
      try{events=JSON.stringify(sanitizeEvents(data.events));if(new TextEncoder().encode(events).length>MAX_BYTES)throw new Error('size')}catch{return json({error:'invalid_events'},400)}
    }
    const db=env.DB, readHash=await hash(data.readToken), writeHash=write?await hash(data.writeToken):null;
    try{
      if(action.endsWith('/read')){
        const row=await db.prepare('SELECT events_json,updated_at FROM calendar_shares WHERE read_hash=?').bind(readHash).first();
        if(!row)return json({error:'not_found'},404);
        return json({events:JSON.parse(row.events_json),updatedAt:row.updated_at});
      }
      if(action.endsWith('/revoke')){
        const r=await db.prepare('DELETE FROM calendar_shares WHERE read_hash=? AND write_hash=?').bind(readHash,writeHash).run();
        return r.meta.changes?json({ok:true}):json({error:'not_found'},404);
      }
      const now=new Date().toISOString();
      if(action.endsWith('/create')){
        // Retry a timed-out create idempotently; a matching read token alone
        // never authorizes edits.
        const existing=await db.prepare('SELECT write_hash FROM calendar_shares WHERE read_hash=?').bind(readHash).first();
        if(existing&&existing.write_hash!==writeHash)return json({error:'conflict'},409);
        if(!existing){
          if(!await creationAllowed(request,env,db))return json({error:'rate_limited'},429);
          const r=await db.prepare('INSERT INTO calendar_shares(read_hash,write_hash,events_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(read_hash) DO NOTHING').bind(readHash,writeHash,events,now).run();
          if(r.meta.changes)return json({ok:true,updatedAt:now},201);
        }
      }
      const r=await db.prepare('UPDATE calendar_shares SET events_json=?,updated_at=? WHERE read_hash=? AND write_hash=?').bind(events,now,readHash,writeHash).run();
      return r.meta.changes?json({ok:true,updatedAt:now}):json({error:'not_found'},404);
    }catch{return json({error:'server_error'},503)}
  }
};
