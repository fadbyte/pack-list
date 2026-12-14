/* PackList service worker. CACHE is derived from the content of the precached files, so any change (code or icon) installs a fresh cache. */
var CACHE='packlist-v2-cf594d1f45d6'; // stamped by scripts/stamp-sw.cjs from a hash of every SHELL file
var SHELL=['./','./index.html','./styles.css','./store.js','./app.js','./manifest.webmanifest',
  './icons/favicon.svg','./icons/favicon-32.png','./icons/apple-touch-icon-180.png',
  './icons/icon-192.png','./icons/icon-512.png','./icons/icon-1024.png','./icons/icon-maskable-192.png','./icons/icon-maskable-512.png'];

self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    // cache:'reload' skips the HTTP cache so a new release never precaches stale files
    return c.addAll(SHELL.map(function(u){return new Request(u,{cache:'reload'})}));
  }).then(function(){return self.skipWaiting()}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k.indexOf('packlist-')===0&&k!==CACHE}).map(function(k){return caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    // app shell, cache-first; fall back to the network if the cache is somehow empty
    e.respondWith(caches.match('./index.html').then(function(r){return r||fetch(req)}));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(function(r){
    return r||fetch(req).then(function(res){
      if(res&&res.ok&&res.type==='basic'){var copy=res.clone();caches.open(CACHE).then(function(c){c.put(req,copy)})}
      return res;
    });
  }));
});
