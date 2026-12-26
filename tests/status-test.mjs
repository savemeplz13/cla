import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=readFileSync('index.html','utf8'),el={},timers=new Set();
const ctx={$:()=>el,setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)}};
vm.runInNewContext(src.slice(src.indexOf('let toastTimer'),src.indexOf('function persist')),ctx);
assert.match(src,/if\(added\)celebrate\('工作已建立'\)/);
assert.doesNotMatch(src,/貓貓|petTimer|cat-toast|摸摸貓咪/);
for(const title of ['工作已建立','薪水入袋！','辛苦了，收工！','願望達標！']){
 ctx.celebrate(title);
 assert.equal(el.textContent,title);assert.equal(el.hidden,false);
 assert.equal(timers.size,1);
}
[...timers][0]();assert.equal(el.hidden,true);
console.log('Plain status and timer reset PASS');
