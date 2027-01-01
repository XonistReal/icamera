// Network first, saved copy when offline or when the network stalls.
'use strict';
const CACHE = 'icamera-4';
const FILES = ['./', 'index.html', 'style.css', 'js/gl.js', 'js/film.js', 'js/emulsion.js', 'js/tape.js', 'js/vbend.js', 'js/digi.js', 'js/bend.js', 'js/cctv.js', 'js/bend-worker.js', 'js/tricks.js', 'js/chain.js', 'js/library.js', 'js/audio.js', 'js/capture.js', 'js/pipeline.js', 'js/play.js', 'js/rolls.js', 'js/ui.js', 'manifest.webmanifest', 'icon.png'];
// Each file on its own, so one missing file does not lose the rest.
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.allSettled(FILES.map(async f => { const r = await fetch(new Request(f, { cache: 'reload' })); if (r.ok) await c.put(f, r); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('icamera-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || q.headers.has('range') || !q.url.startsWith(self.registration.scope)) return;
  let stored = null; // asks the server whether a file changed, so a new release never mixes with old pieces
  const net = fetch(q, { cache: 'no-cache' }).then(r => {
    if (r.ok && r.type === 'basic') { const copy = r.clone(); stored = caches.open(CACHE).then(c => c.put(q.url.split(/[?#]/)[0], copy)); }
    return r;
  });
  e.waitUntil(net.then(() => stored).catch(() => {}));
  const saved = async () => { const c = await caches.open(CACHE); return await c.match(q, { ignoreSearch: true }) || (q.mode === 'navigate' ? await c.match('./') || await c.match('index.html') : undefined); };
  e.respondWith((async () => {
    let t; const slow = new Promise(r => { t = setTimeout(r, 4000, null); });
    try { const r = await Promise.race([net, slow]); if (r) return r; } catch { return await saved() || Response.error(); } finally { clearTimeout(t); }
    return await saved() || net;
  })());
});
