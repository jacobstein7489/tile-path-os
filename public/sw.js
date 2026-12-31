/* Tile OS on the device — so the app opens with no signal (a basement, a new building).
 *   the page: always the newest from the network when there's signal (a refresh always gets a new version: it waits
 *   for the network); with no signal, or one so slow nothing comes for a few seconds, the copy kept from last time.
 *   The app also checks for a new version and moves to it by itself (lib/device)
 *   the app's files (scripts, styles, pictures, fonts): kept the first time they load, then served from here — their
 *   names change with every new version, so nothing goes stale
 * The company's data never goes through here: the app keeps its own copy and sends what was done once the signal is
 * back. Sign-in, the database and the server's functions always go straight to the network. */
/* one copy per version of the app (the page registers /sw.js?v=<version>) — a new version clears the old copy */
const CACHE = 'tileos-app-' + (new URL(self.location.href).searchParams.get('v') || '1')
const PAGE = '/__tileos_page'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

/* the page tells it what it loaded before this was running */
self.addEventListener('message', (e) => {
  const d = e.data || {}
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    if (d.page) {
      try { const r = await fetch('/?_v=' + Date.now().toString(36), { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) await c.put(PAGE, r) } catch { /* no signal */ }
      /* the page asked to know when it's kept (it's about to move to the new version) */
      if (e.ports && e.ports[0]) e.ports[0].postMessage({ kept: true })
    }
    const urls = Array.isArray(d.keep) ? d.keep.slice(0, 400) : []
    await Promise.all(urls.map(async (u) => {
      try {
        if (await c.match(u)) return
        const r = await fetch(u, { credentials: 'same-origin' })
        if (r.ok) await c.put(u, r)
      } catch { /* fine */ }
    }))
  })())
})

const isFile = (url) => url.pathname.startsWith('/assets/') || /\.(js|mjs|css|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|webmanifest)$/i.test(url.pathname)

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
  if (url.origin !== self.location.origin && !fonts) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_serverFn') || url.pathname.startsWith('/_server')) return
  /* which version the server has (lib/device asks): always the server's own answer */
  if (url.pathname === '/version.json') return
  if (req.mode === 'navigate') {
    /* only the app's own page ("/") comes from the kept copy — any other page (privacy, terms, fresh) is the network's */
    if (url.pathname !== '/') return
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      /* the newest page, past every cache on the way — a new version shows the moment it's published (a refresh always
         gets it) — and kept for next time. Asked for at an address of its own each time, so no cache between here and
         the server (a phone's network, the host's) can hand back an old copy */
      const fresh = new URL(url.href)
      fresh.searchParams.set('_v', Date.now().toString(36))
      /* (Dec 8) the page shows the moment it starts coming, and is kept for next time on the side. It comes in pieces:
         waiting for all of it to be kept before showing it lost the race below, so a refresh showed the old copy and a
         new version didn't come in */
      const net = fetch(fresh.href, { credentials: 'same-origin', cache: 'no-store' }).then((res) => {
        if (res.ok) { const keep = c.put(PAGE, res.clone()).catch(() => null); try { e.waitUntil(keep) } catch { /* kept anyway */ } }
        return res
      })
      const kept = await c.match(PAGE)
      if (!kept) {
        try { return await net } catch { return (await c.match(req)) || Response.error() }
      }
      /* opened here before. With no signal at all (a basement, a new building): the kept copy, right away. A refresh
         (the browser's reload): the newest, waited for — it's asked for. Opening it: the newest when it starts coming
         within a few seconds, otherwise the kept copy (the newest still comes in, is kept, and the app moves to it by
         itself) */
      const offline = self.navigator && self.navigator.onLine === false
      const refresh = req.cache === 'no-cache' || req.cache === 'reload'
      if (offline) { e.waitUntil(net.catch(() => null)); return kept }
      const slow = new Promise((r) => setTimeout(() => r(null), refresh ? 15000 : 4000))
      const first = await Promise.race([net.catch(() => null), slow])
      if (first && first.ok) return first
      e.waitUntil(net.catch(() => null))
      return kept
    })())
    return
  }
  if (fonts || isFile(url)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      const hit = await c.match(req)
      if (hit) return hit
      try {
        const res = await fetch(req)
        if (res.ok || res.type === 'opaque') await c.put(req, res.clone())
        return res
      } catch {
        return Response.error()
      }
    })())
  }
})

/* ---------------- notifications: what's due, even with the app closed ----------------
 * The server sends a sealed message (lib/remind.server); here it shows as a notification. Tap it: the app opens (or
 * comes to the front) right on that thing. With the app on screen on a computer or an Android phone, it shows in the
 * app instead (an iPhone always shows it: it must). */
const webkit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Android/.test(navigator.userAgent)
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data ? e.data.text() : '' } }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    wins.forEach((w) => { try { w.postMessage({ tileosPush: d }) } catch { /* fine */ } })
    if (!webkit && wins.some((w) => w.focused && w.visibilityState === 'visible')) return
    let title = d.title || 'Tile OS'
    let body = d.body || ''
    let tag = d.tag || undefined
    let open = d.open || null
    let lines = null
    /* (Dec 8) yesterday's are gone once today's come (the app clears them too, when it opens) — and more of one kind the
       same day (two crews' daily updates) are one notification, a line each: "2 daily updates". (Dec 30) An iPhone doesn't
       say when one came, so it's kept with it; and it can't put a new one in an old one's place, so there each is its own,
       with only what's new in it */
    try {
      const shown = await self.registration.getNotifications()
      const today = new Date().toDateString()
      const dayOf = (n) => { const at = (n.data && n.data.at) || n.timestamp; return at ? new Date(at).toDateString() : '' }
      shown.forEach((n) => { if (dayOf(n) && dayOf(n) !== today) n.close() })
      if (d.group && !webkit) {
        const same = shown.filter((n) => n.data && n.data.group === d.group && dayOf(n) === today)
        const before = same.flatMap((n) => n.data.lines || [])
        lines = [...before, d.line || [title, body].filter(Boolean).join(' · ')]
        if (before.length) {
          same.forEach((n) => n.close())
          /* (Dec 29) a job's chat: the job's name, its last few messages, and a tap opens it */
          const chat = d.group.startsWith('chat:')
          title = chat ? title : d.group === 'daily' ? `${lines.length} daily updates` : `${lines.length} updates`
          body = (chat ? lines.slice(-5) : lines).join('\n')
          tag = 'g:' + d.group
          if (!chat) open = { t: 'inbox' }
        }
      }
    } catch { /* this browser can't list them: one each, as before */ }
    /* (Dec 4) it stays on the screen until it's tapped or swiped away, wherever the phone allows it (a computer, most
       Androids; an iPhone keeps it on screen when its banner style is Persistent: Settings, Notifications) — and it
       always stays in the list of notifications */
    await self.registration.showNotification(title, {
      body,
      tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      requireInteraction: true,
      timestamp: Date.now(),
      data: { open, group: d.group || null, lines, at: Date.now() },
    })
  })())
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const open = (e.notification.data && e.notification.data.open) || null
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const w = wins.find((c) => new URL(c.url).origin === self.location.origin)
    if (w) {
      try { await w.focus() } catch { /* fine */ }
      if (open) w.postMessage({ tileosOpen: open })
      return
    }
    await self.clients.openWindow('/' + (open ? '?open=' + encodeURIComponent(JSON.stringify(open)) : '') + '#/today')
  })())
})
