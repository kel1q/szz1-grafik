/* SZZ1 · Grafik — service worker.
   Pliki aplikacji działają offline; sam grafik trzyma strona (ostatnie dane z godziną).
   Przy KAŻDYM wydaniu zmień VERSION tutaj oraz ?v= w index.html — wtedy telefony pobiorą nowe pliki.
   v2.1: nowa wersja przejmuje aplikację od razu (skipWaiting + clients.claim), strona pokazuje baner „Jest nowa wersja — Odśwież”. */
const V = '3.4.0';
const VERSION = 'szz1-grafik-v' + V;
const CORE = ['./index.html', './config.js', './app.css?v=' + V, './app.js?v=' + V, './music.js?v=' + V];
const EXTRA = ['./manifest.webmanifest', './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png'];
const fresh = u => new Request(u, {cache: 'reload'});

self.addEventListener('install', e => {
  // najpierw komplet plików, dopiero potem przejęcie — inaczej telefon bez zasięgu zostałby z połową aplikacji
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(CORE.map(fresh)).then(() => Promise.all(EXTRA.map(u => c.add(fresh(u)).catch(() => null)))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// strona i config.js: najpierw sieć, a gdy jej brak albo odpowiada dłużej niż 4 s — wersja zapisana
function netFirst(url, key) {
  const cached = () => caches.match(key);
  const net = fetch(url, {cache: 'no-cache'}).then(r => {
    if (!r.ok) throw new Error(r.status);
    const c = r.clone(); caches.open(VERSION).then(x => x.put(key, c)); return r;
  });
  const slow = new Promise(res => setTimeout(res, 4000)).then(cached).then(hit => hit || net);
  return Promise.race([net, slow]).catch(() => cached().then(hit => hit || Response.error()));
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // zapytania do API idą prosto do sieci
  if (req.mode === 'navigate') { e.respondWith(netFirst('./index.html', './index.html')); return; }
  if (url.pathname.endsWith('/config.js')) { e.respondWith(netFirst('./config.js', './config.js')); return; }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); } return r;
  })));
});
