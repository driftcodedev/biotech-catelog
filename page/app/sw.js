/* Slab Show Scanner's offline copy: the app and the barcode reader stay on the phone, so a show hall with weak signal still
   opens it at once. The app's own files: the copy on the phone first, a newer one fetched behind it for the next start.
   The card data (data.bin) and the slabs' own sales (certsales.bin): asked for with ?c=1 (the app's start, 2026-12-23) the
   copy on the phone at once, when there is one; asked for plainly, the network when it answers within 6 seconds, else that
   copy. An answer from the phone's copy says so (x-ssc-kept), so the app knows a newer file may still be out there. */
const CACHE = 'ssc-v101';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'scan-worker.js', 'finder.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'zxing/reader.js', 'zxing/zxing_reader.wasm'];
const DATA = ['data.bin', 'certsales.bin'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
// a new version takes the card data along (it used to start without a copy: no signal then meant no prices)
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  for (const k of (await caches.keys()).filter(k => k !== CACHE)) {
    try { const o = await caches.open(k); for (const n of DATA) if (!(await c.match(n))) { const r = await o.match(n, {ignoreSearch: true}); if (r) await c.put(n, r); } } catch (x) { /* the network has it */ }
    await caches.delete(k);
  }
  await self.clients.claim();
})()); });
const keep = (req, res) => { if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)).catch(() => {}); } return res; };
const kept = r => { const h = new Headers(r.headers); h.set('x-ssc-kept', '1'); return new Response(r.body, {status: 200, headers: h}); };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), scope = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(scope)) return;   // the door, pictures: straight to the network
  if (DATA.some(n => u.pathname === scope + n)) {
    const req = e.request, name = u.origin + u.pathname, cached = () => caches.match(name, {ignoreSearch: true}).then(r => r && kept(r));
    const net = () => new Promise(resolve => {
      let done = false;
      const t = setTimeout(async () => { const c = await cached(); if (c && !done) { done = true; resolve(c); } }, 6000);
      fetch(req).then(res => { keep(name, res); if (!done) { done = true; clearTimeout(t); resolve(res); } })
        .catch(async () => { const c = await cached(); if (!done) { done = true; clearTimeout(t); resolve(c || Response.error()); } });
    });
    e.respondWith(u.searchParams.get('c') === '1' ? cached().then(c => c || net()) : net());
    return;
  }
  if (u.pathname.startsWith(scope + 'names/')) {           // the names of a slab's last sales (g76): the newest when there is signal, else the phone's copy
    e.respondWith(fetch(e.request).then(res => keep(u.origin + u.pathname, res)).catch(async () => (await caches.match(u.origin + u.pathname)) || Response.error()));
    return;
  }
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => {
    const net = fetch(e.request).then(res => keep(e.request, res));
    if (hit) { net.catch(() => {}); return hit; }
    return net.catch(() => caches.match('index.html'));
  }));
});
