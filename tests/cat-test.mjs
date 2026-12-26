import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=readFileSync('index.html','utf8'),el={replaceChildren(...nodes){this.nodes=nodes}};
const timers=new Map(),ctx={$:()=>el,document:{createElement:tag=>({tag,setAttribute(){}})},setTimeout(fn,t){timers.set(t,fn);return t},clearTimeout(t){timers.delete(t)}};
vm.runInNewContext(src.slice(src.indexOf('let toastTimer'),src.indexOf('function persist')),ctx);
for(const kind of ['new','paid','done','goal']){
 ctx.celebrate('OK','Saved',kind);
 const [art,h,p]=el.nodes;
 assert.equal(art.type,'button');assert.equal(art.className,'pet '+kind);
 assert.match(art.innerHTML,/class="paw"/);assert.equal(el.hidden,false);
 art.onclick();assert.equal(art.className,'pet purr');assert.equal(h.textContent,'OK');
 timers.get(1550)();assert.equal(p.textContent,'Saved');
 art.onclick();ctx.celebrate('Next','B','new');assert(!timers.has(1550));
 timers.get(3200)();assert.equal(el.hidden,true);
}
assert.match(src,/prefers-reduced-motion:reduce\)\{\.cat-toast \.pet/);
console.log('Cat states, interaction, reset, motion preference and dismissal PASS');
