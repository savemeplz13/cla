// Build replaces this revision with a content hash; no manual cache bumps.
const CACHE = 'cla-shell-__CLA_VERSION__';
const scope = self.registration.scope;
const shell = ['./index.html','./share.html','./share-owner.js','./share-view.js','./pwa.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./version.json'].map(p=>new URL(p,scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await c.addAll(shell.map(p=>new Request(p,{cache:'reload'})));
})()));
self.addEventListener('message',e=>{if(e.data?.type==='CLA_ACTIVATE')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('cla-shell-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(scope)||u.pathname.includes('/api/')||u.pathname.endsWith('/version.json'))return;
  if(e.request.mode==='navigate'){
    const file=u.pathname.endsWith('/share')||u.pathname.endsWith('/share.html')?'./share.html':'./index.html';
    e.respondWith((async()=>{
      const c=await caches.open(CACHE),hit=await c.match(new URL(file,scope).href);
      return hit||fetch(e.request);
    })());return;
  }
  const href=u.href.split('?')[0];if(shell.includes(href))e.respondWith(caches.open(CACHE).then(async c=>await c.match(href)||fetch(e.request)));
});
