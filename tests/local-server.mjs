import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,createReadStream,statSync} from 'node:fs';
import {join,resolve,extname} from 'node:path';
import worker from '../_worker.js';
const root=resolve('dist'),sql=new DatabaseSync(':memory:');
sql.exec(readFileSync('migrations/0001_calendar_shares.sql','utf8'));
const DB={prepare(query){return {bind(...args){return {
  async first(){return sql.prepare(query).get(...args)},
  async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}
}}}}};
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
createServer(async(req,res)=>{
 try{
  const origin='http://'+req.headers.host,path=new URL(req.url,origin).pathname;
  if(path.startsWith('/api/')){
    let chunks=[];for await(const c of req)chunks.push(c);
    const r=await worker.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,body:req.method==='POST'?Buffer.concat(chunks):undefined}),{DB,RATE_LIMIT_SECRET:'test-only-secret'});
    res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  const file=join(root,path==='/'?'index.html':path==='//share'||path==='/share'?'share.html':path.slice(1));
  if(!file.startsWith(root+'/')||!statSync(file).isFile())throw new Error('not found');
  res.writeHead(200,{'Content-Type':types[extname(file)]||'text/plain','Cache-Control':'no-store'});createReadStream(file).pipe(res);
 }catch(e){res.writeHead(404);res.end('not found')}
}).listen(8788,'127.0.0.1',()=>console.log('Local CLA test on :8788'));
