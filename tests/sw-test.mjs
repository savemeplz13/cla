import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const handlers={},memory=new Map(),scope='https://example.test/';
let claimed=false,skipped=false;
const mkCache=()=>({async addAll(reqs){for(const r of reqs)memory.set(r.url,new Response('cached '+r.url))},async match(path){return memory.get(path)?.clone()}});
const ctx={URL,Request,Response,caches:{async open(){return mkCache()},async keys(){return ['cla-shell-old','another-app']},async delete(k){assert.equal(k,'cla-shell-old')}},self:{registration:{scope},location:{origin:'https://example.test'},clients:{async claim(){claimed=true}},skipWaiting(){skipped=true},addEventListener(k,fn){handlers[k]=fn}},fetch:async()=>new Response('network')};
vm.runInNewContext(readFileSync('dist/sw.js','utf8'),ctx);
async function wait(k){let p;handlers[k]({waitUntil(x){p=x}});if(p)await p}
await wait('install');assert(memory.has(scope));assert(memory.has(scope+'share'));assert(memory.has(scope+'interaction.js'));
handlers.message({data:{type:'CLA_ACTIVATE'}});assert(skipped);await wait('activate');assert(claimed);
const capture=(url,method,mode)=>{let p;handlers.fetch({request:{url,method,mode},respondWith(x){p=x}});return p};
assert.match(await (await capture(scope,'GET','navigate')).text(),/cached.*test\/$/);
assert.match(await (await capture(scope+'share','GET','navigate')).text(),/cached.*share$/);
assert.equal(capture(scope+'api/share/read','POST','cors'),undefined);
assert.equal(capture(scope+'version.json','GET','cors'),undefined);
console.log('Service Worker: install cache, activate, old cache cleanup, offline routes, API bypass PASS');
