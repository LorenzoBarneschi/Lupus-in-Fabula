const CACHE='lupus-engine-v1';
const FILES=[
  "./",
  "index.html",
  "style.css",
  "app.js",
  "engine.js",
  "data.js",
  "manifest.json",
  "assets/amanti_1.webp",
  "assets/amanti_2.webp",
  "assets/appestato.webp",
  "assets/assassino.webp",
  "assets/banner.webp",
  "assets/cappuccetto.webp",
  "assets/censuratore.webp",
  "assets/cieco.webp",
  "assets/dama.webp",
  "assets/guardia.webp",
  "assets/icon-192.png",
  "assets/icon.webp",
  "assets/icon.webp",
  "assets/licantropo.webp",
  "assets/lupo_1.webp",
  "assets/lupo_2.webp",
  "assets/lupo_3.webp",
  "assets/lupo_alpha.webp",
  "assets/medium.webp",
  "assets/monaca.webp",
  "assets/narratore.webp",
  "assets/pazzo.webp",
  "assets/pergamena.webp",
  "assets/retro.webp",
  "assets/veggente.webp",
  "assets/villaggio.webp",
  "assets/villico_1.webp",
  "assets/villico_2.webp",
  "assets/villico_3.webp",
  "assets/villico_4.webp",
  "assets/villico_5.webp"
];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin) return;
  e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
