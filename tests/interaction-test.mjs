import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const events=new Map();
class Element {
  constructor(editable=false){this.editable=editable}
  closest(){return this.editable ? this : null}
}
const ctx={Element,document:{addEventListener(type,fn,opts){events.set(type,{fn,opts})}}};
vm.runInNewContext(readFileSync('interaction.js','utf8'),ctx);
function prevented(type,props={}){
  let canceled=false;
  const entry=events.get(type);
  assert(entry, type+' handler');
  entry.fn({cancelable:true,target:new Element(),preventDefault(){canceled=true},...props});
  return canceled;
}
for(const type of ['gesturestart','gesturechange','gestureend','dragstart','selectstart','dblclick'])assert(prevented(type), type);
assert(prevented('touchmove',{touches:[{},{}]}));
assert(!prevented('touchmove',{touches:[{}]}));
assert(!prevented('wheel',{ctrlKey:false,metaKey:false}));
assert(prevented('wheel',{ctrlKey:true}));
assert(prevented('wheel',{metaKey:true}));
for(const key of ['+','=','-','0'])assert(prevented('keydown',{ctrlKey:true,key}));
assert(!prevented('keydown',{ctrlKey:true,key:'a'}));
assert(!prevented('selectstart',{target:new Element(true)}));
assert(!prevented('dblclick',{target:new Element(true)}));
assert(!prevented('gesturestart',{cancelable:false}));
assert.equal(events.get('touchmove').opts.passive,false);
assert.equal(events.get('wheel').opts.passive,false);
// No browser-specific dependencies; assert the markup and build integrate the shared guard.
for(const file of ['index.html','share.html']){
  const html=readFileSync(file,'utf8');
  assert.match(html,/<meta name="viewport" content="[^"]*maximum-scale=1[^"]*user-scalable=no/);
  assert.match(html,/touch-action:pan-x pan-y/);
  assert.match(html,/\*-?\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
  assert.match(html,/<script src="\.\/interaction\.js" defer><\/script>/);
  assert.equal(readFileSync('dist/'+file,'utf8'),html);
}
const owner=readFileSync('index.html','utf8');
assert.match(owner,/<label>計價方式<select name="pricing"[^>]*>.*?<\/select><\/label><label id="amountLabel">.*?<input[^>]*name="amount"/s);
assert.match(owner,/\.grid,\.day\{touch-action:none/);
assert.match(owner,/grid\.addEventListener\('pointerdown'/);
assert.match(owner,/grid\.addEventListener\('pointermove'/);
assert.match(owner,/grid\.addEventListener\('pointerup'/);
assert.equal(readFileSync('dist/interaction.js','utf8'),readFileSync('interaction.js','utf8'));
console.log('Interaction: markup/order, event guards, single-touch/scroll/edit exceptions, calendar pointer handlers and build PASS');
