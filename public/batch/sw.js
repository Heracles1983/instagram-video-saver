const CACHE="heracles-video-v3-shell-1";
const SHELL=["./index.html","./style.css","./app.mjs","./core.mjs","./icon.svg","./icon.png","./manifest.webmanifest"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith("heracles-ins-v2-shell-")||k.startsWith("heracles-video-v3-shell-"))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||!SHELL.some(p=>new URL(p,self.location.href).pathname===u.pathname))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));});

