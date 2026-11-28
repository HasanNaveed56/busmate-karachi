/* BusMate service worker: makes the app open offline, keeps route/stop data and map tiles you have seen,
   and shows phone notifications. Live data (arrivals, journeys, buses, favorites, login) is never cached. */
const VERSION = 'v1', SHELL = `bm-shell-${VERSION}`, DATA = `bm-data-${VERSION}`, TILES = 'bm-tiles-v1'
const DATA_RE = /^\/api\/(routes(\/\d+(\/stops|\/fare)?)?|stops(\/\d+(\/routes)?)?|map\/routes)$/
const MAX_TILES = 400

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, DATA, TILES].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})

async function networkFirst(req, name, ms = 4000) {
  const cache = await caches.open(name), net = fetch(req)
  try {
    const res = await Promise.race([net, new Promise((_, rej) => setTimeout(rej, ms))])
    if (res.ok) cache.put(req, res.clone())
    return res
  } catch {
    const hit = await cache.match(req)
    if (hit) return hit
    const res = await net                      // nothing saved: wait for the real answer (or fail honestly)
    if (res.ok) cache.put(req, res.clone())
    return res
  }
}
async function staleWhileRevalidate(req, name, trim) {
  const cache = await caches.open(name), hit = await cache.match(req)
  const refresh = fetch(req).then(res => { if (res.ok || res.type === 'opaque') { cache.put(req, res.clone()); if (trim) trimCache(cache, trim) } return res }).catch(() => hit)
  return hit || refresh
}
async function trimCache(cache, max) { const keys = await cache.keys(); for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]) }

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.hostname.endsWith('tile.openstreetmap.org')) return e.respondWith(staleWhileRevalidate(req, TILES, MAX_TILES))
  if (url.pathname.startsWith('/api/')) { if (DATA_RE.test(url.pathname)) e.respondWith(networkFirst(req, DATA)); return }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(staleWhileRevalidate(req, SHELL))
  if (url.origin !== self.location.origin) return
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req, SHELL, 3000).catch(() => caches.match('/')))
  if (url.pathname.startsWith('/assets/')) return e.respondWith(caches.match(req).then(h => h || fetch(req).then(res => { const c = res.clone(); caches.open(SHELL).then(x => x.put(req, c)); return res })))
  e.respondWith(staleWhileRevalidate(req, SHELL))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => (list.length ? list[0].focus() : self.clients.openWindow('/'))))
})
