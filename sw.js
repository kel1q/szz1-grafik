/* SZZ1 · Grafik — service worker.
   The app shell works offline; the schedule itself is kept by the page (last data shown with its time).
   Bump VERSION on every release so phones pick up the new files.
   v2.0: the shell lists only files that exist (missing icons used to break the install), each file is cached on its own. */
const VERSION = 'szz1-grafik-v2.0.0';
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest', './app.css?v=2.0.0', './app.js?v=2.0.0', './icons/icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null)))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API calls (POST to Google) go straight to the network
  // config.js and the page: network first (fresh settings), cache when offline
  if (req.mode === 'navigate' || url.pathname.endsWith('/config.js')) {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(req.mode === 'navigate' ? './index.html' : req, c)); return r; })
      .catch(() => caches.match(req.mode === 'navigate' ? './index.html' : req)));
    return;
  }
  // everything else (versioned files, encrypted game parts): cache first
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); } return r; })));
});
