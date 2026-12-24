// Szolgáltatásmunkás: az első betöltés után a játék internet nélkül is elindul.
// A tároló nevébe az építés a tartalom ujjlenyomatát írja, így minden új kiadás friss tárolót kap.
const PREFIX = 'karacsonyi-posta-', CACHE = PREFIX + '__VERSION__';
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// a github.io cím más projektekkel közös: csak a saját régi tárolóinkat töröljük
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const urls = new Set(FILES.map(f => new URL(f, self.registration.scope).href));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); u.search = u.hash = '';
  if (e.request.method !== 'GET' || !urls.has(u.href)) return;
  const saved = () => caches.open(CACHE).then(c => c.match(u.href));
  if (e.request.mode !== 'navigate') return e.respondWith(saved().then(r => r || fetch(e.request)));
  // az oldalból a friss változat kell, de gyenge hálózaton 4 másodperc után jön a mentett
  e.respondWith((async () => {
    const net = fetch(e.request), late = new Promise(r => setTimeout(r, 4000));
    try { const r = await Promise.race([net, late]); if (r && r.ok) return r; } catch { }
    return (await saved()) || net;
  })());
});
