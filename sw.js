/* Keeps the whole app on the phone so it opens offline. Raise VERSION with every change, or phones keep the old one. */
const VERSION = 'tonecopy-2';
const FILES = ['./', 'engine.js', 'recipes.js', 'sims-colour.json', 'sims-mono.json', 'manifest.webmanifest', 'fonts/400.woff2', 'fonts/500.woff2', 'fonts/700.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('tonecopy-') && n !== VERSION).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
