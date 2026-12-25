const CACHE='my-reminder-pwa-v1';
const CORE=['./','./index.html','./manifest.json','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  if(event.request.method!=='GET')return;
  if(url.pathname.includes('/icons/')||url.pathname.endsWith('/manifest.json')||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/')){
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));return response;})));
  }
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();const target=event.notification.data&&event.notification.data.url;
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const client of list){if('focus' in client){client.focus();if(target&&'navigate' in client)return client.navigate(target);return;}}
    if(target)return clients.openWindow(target);return clients.openWindow('./');
  }));
});
