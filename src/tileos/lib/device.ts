/* The app kept on the device (a service worker, /sw.js), so it opens with no signal — the data comes from the copy the
 * app keeps itself (lib/cloud). Only on the published app (or the company's own address) — never inside the Lovable
 * editor's preview, where the code changes all the time. */
import { PUBLISHED } from './save'

declare const __BUILT__: string
/* each new version gets its own copy on the device (the old one is cleared), so it never fills up */
const VERSION = typeof __BUILT__ !== 'undefined' ? __BUILT__.replace(/[^0-9]/g, '').slice(0, 14) : 'dev'

/** the app doesn't zoom: an iPhone's Safari ignores the page's "no zoom" setting, so its pinch is stopped here (the
 *  double tap is stopped by the page's touch setting, in styles.css) */
export function lockZoom() {
  if (typeof document === 'undefined') return
  const stop = (e: Event) => e.preventDefault()
  for (const k of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(k, stop, { passive: false })
}

/** the published app (or the company's own address) — not the editor's preview, not this computer's test server */
export function onDevice(): boolean {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || import.meta.env.DEV) return false
  if (window.self !== window.top) return false
  const host = location.hostname
  const published = (() => { try { return new URL(PUBLISHED).hostname } catch { return '' } })()
  const lovable = /(^|\.)lovable(project)?\.(app|com|dev)$/.test(host)
  if (lovable && host !== published) return false
  return host !== 'localhost' && host !== '127.0.0.1'
}

export function keepAppOnDevice() {
  if (!onDevice()) return
  /* what this page already loaded (before the service worker was there) is kept too, and the page itself */
  const keep = (w: ServiceWorker | null | undefined) => {
    const files = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin) && /\.(js|mjs|css|svg|png|webp|woff2?)(\?|$)/i.test(u))
    w?.postMessage({ keep: files, page: true })
  }
  navigator.serviceWorker.register(`/sw.js?v=${VERSION}`).then(async () => {
    const reg = await navigator.serviceWorker.ready
    if (reg.active?.scriptURL.includes(`v=${VERSION}`)) { keep(reg.active); return }
    /* a new version's first open: the old one is still in charge for a moment — it's this version's that keeps it
       (the old one's copy is cleared when the new one takes over), so it opens with no signal from the very next time */
    navigator.serviceWorker.addEventListener('controllerchange', () => keep(navigator.serviceWorker.controller), { once: true })
  }).catch(() => { /* the app still works online */ })
}

/* ---------------- a new version published: the app moves to it by itself ----------------
 * Every build writes /version.json with the time it was built (vite.config.ts). The app asks for it when it opens,
 * every time it comes back on screen (from another app or tab, any length of time) and every minute while it's on
 * screen. A different time from its own means a newer version is out, and the app moves to it: right away when
 * nothing's going on (no window or menu open, nothing being typed, everything saved, nothing being read, not touched
 * for a moment); otherwise a small blue button says so (one tap moves now) and it moves by itself as soon as nothing's
 * going on. Moving clears the copy of the app kept on the device (the service worker's files, never the company's
 * data), so the newest always comes from the server. Then it says "Updated". A build from before /version.json: the
 * server's page names the app's files instead, and a name this copy never loaded means newer. */
const BUILT_AT = typeof __BUILT__ !== 'undefined' ? __BUILT__ : ''
/** this copy of the app */
const MINE = BUILT_AT || 'dev'
/** the server's version and page right now — at an address of their own each time, so no cache on the way hands
 *  back an old one */
const VERSION_NOW = () => '/version.json?t=' + Date.now().toString(36)
const PAGE_NOW = () => '/?_v=' + Date.now().toString(36)
const ASSET = /\/assets\/([\w.-]+\.(?:js|css))/g
/** the app's file names a page names */
export const assetsIn = (text: string): Set<string> => new Set(Array.from(text.matchAll(ASSET), (m) => m[1]))
/** the server's page names a file this one never loaded */
export const isNewer = (html: string, loaded: Set<string>): boolean => {
  const theirs = Array.from(assetsIn(html))
  return theirs.length > 0 && loaded.size > 0 && theirs.some((n) => !loaded.has(n))
}
function loadedFiles(): Set<string> {
  const out = new Set<string>()
  try { performance.getEntriesByType('resource').forEach((e) => { const m = e.name.match(/\/assets\/([\w.-]+\.(?:js|css))(?:[?#]|$)/); if (m) out.add(m[1]) }) } catch { /* fine */ }
  try { assetsIn(document.documentElement.outerHTML).forEach((x) => out.add(x)) } catch { /* fine */ }
  return out
}
type Ask = {
  /** for the tests: the server's /version.json and page, and what this copy is and loaded */
  version?: () => Promise<Response>
  page?: () => Promise<string>
  loaded?: Set<string>
  mine?: string
}
/** a newer version on the server: what it is (its build time, or its files' names) — null when it's this one. Throws
 *  with no signal. */
export async function serverNewer(o: Ask = {}): Promise<{ to: string } | null> {
  const mine = o.mine ?? MINE
  if (mine !== 'dev') {
    const r = await (o.version ? o.version() : fetch(VERSION_NOW(), { cache: 'no-store', credentials: 'same-origin' }))
    if (r.ok) {
      let built = ''
      try { const j = await r.json(); built = typeof j?.built === 'string' ? j.built : '' } catch { /* not the file (a build from before it) */ }
      if (built === mine) return null
      /* (Dec 8) newer — once the server's page is the new one too (right after publishing, the page can take a moment
         longer than this file to be everywhere: moving before that opened the old one again, and it stopped trying).
         A page that can't be read or names no files: it's taken as new */
      if (built) {
        let html = ''
        try { html = o.page ? await o.page() : await (await fetch(PAGE_NOW(), { cache: 'no-store', credentials: 'same-origin' })).text() } catch { /* below */ }
        const theirs = assetsIn(html)
        if (theirs.size && !isNewer(html, o.loaded || loadedFiles())) return null
        return { to: built }
      }
    }
  }
  const html = o.page ? await o.page() : await (await fetch(PAGE_NOW(), { cache: 'no-store', credentials: 'same-origin' })).text()
  return isNewer(html, o.loaded || loadedFiles()) ? { to: Array.from(assetsIn(html)).sort().join(',') } : null
}

/* moving: which version it moved to, from which, when. Opened on a different one after: "Updated". Still the same one
   after (it didn't take): it doesn't go round reloading — the button shows, and its tap clears everything kept */
const MOVED = 'tileos-moved-to'
/* (Dec 8) two minutes, not ten — and the second try clears everything kept (move) */
const AGAIN_MS = 2 * 60 * 1000
type Moved = { to: string; from: string; at: number }
const readMoved = (): Moved | null => { try { const v = JSON.parse(localStorage.getItem(MOVED) || 'null'); return v && typeof v.to === 'string' && typeof v.from === 'string' ? v : null } catch { return null } }
const writeMoved = (to: string, from = MINE) => { try { localStorage.setItem(MOVED, JSON.stringify({ to, from, at: Date.now() } satisfies Moved)) } catch { /* private window */ } }
/** opened right after moving to a newer version: true once (the app says "Updated") */
export function justUpdated(mine = MINE): boolean {
  const m = readMoved()
  if (!m) return false
  if (m.from === mine) { if (Date.now() - m.at > AGAIN_MS) try { localStorage.removeItem(MOVED) } catch { /* fine */ } return false }
  try { localStorage.removeItem(MOVED) } catch { /* fine */ }
  return Date.now() - m.at < 5 * 60 * 1000
}

/* a newer version is out but the app is in the middle of something: a small button says so — one tap moves to it */
let ready = false
const readyWatch = new Set<() => void>()
const setReady = (on: boolean) => { if (ready === on) return; ready = on; readyWatch.forEach((f) => f()) }
/** a new version is waiting */
export const updateReady = () => ready
export function watchUpdateReady(f: () => void) { readyWatch.add(f); return () => { readyWatch.delete(f) } }
/** for the test app: as if a new version were waiting */
export const showUpdateReady = (on = true) => setReady(on)

/* ---- nothing going on ---- */
let lastTouch = 0
/** when it opened, or last came back on screen */
let shownAt = Date.now()
/** a tap, a key, a scroll — the person is using it */
export const noteTouch = (at = Date.now()) => { lastTouch = at }
export const noteShown = (at = Date.now()) => { shownAt = at }
const typing = (): boolean => {
  const a = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null
  if (!a) return false
  if (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return true
  return a.tagName === 'INPUT' && !/^(button|checkbox|radio|submit|reset|range|color|file|image)$/i.test((a as HTMLInputElement).type)
}
const somethingOpen = (): boolean => typeof document !== 'undefined' && !!document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[data-radix-popper-content-wrapper]')
/** nothing going on: no window or menu open, nothing being typed, the app's own check (`idle`: everything saved,
 *  nothing being read). (Dec 7) Just opened or brought back: right away, before you're into it — a phone is picked up,
 *  tapped and put down again, so waiting for it to sit untouched meant it hardly ever moved; while it's being used:
 *  once it's left alone for a few seconds */
export function quietNow(idle: () => boolean, now = Date.now()): boolean {
  if (!idle() || typing() || somethingOpen()) return false
  if (now - shownAt < 15000) return true
  return now - lastTouch >= 8000
}

/* ---- moving ---- */
let beforeMove: (() => Promise<void>) | null = null
/** what has to happen right before the app reloads itself (lib/cloud: what's waiting is saved first) */
export const onBeforeMove = (f: () => Promise<void>) => { beforeMove = f }
let moving = false
/** the newer version found, not moved to yet */
let pending = ''
/** clear the copy kept on the device and open the newest from the server. `hard` (the button, Version): the service
 *  worker goes too — it comes back by itself right after (and notifications with it, lib/notify) */
async function move(to: string | null, o: { hard?: boolean; reload?: () => void } = {}) {
  if (moving) return
  moving = true
  /* (Dec 8) moved to this one before and it didn't take: this time everything kept goes (the service worker too) */
  const m = to ? readMoved() : null
  const again = !!m && m.to === to && m.from === MINE
  if (to) writeMoved(to)
  try { await Promise.race([beforeMove?.(), new Promise((r) => setTimeout(r, 4500))]) } catch { /* it's kept on the device anyway */ }
  if (o.hard || again) try { const regs = (await navigator.serviceWorker?.getRegistrations?.()) || []; await Promise.all(regs.map((r) => r.unregister())) } catch { /* fine */ }
  try { const keys = await caches.keys(); await Promise.all(keys.filter((k) => k.startsWith('tileos-app-')).map((k) => caches.delete(k))) } catch { /* fine */ }
  /* (Dec 9) a clean start: the page at an address of its own, so no copy anywhere (the phone's, the network's) can hand
     back the old one — what clearing the browser's data did by hand */
  const fresh = () => { try { const u = new URL(location.href); u.searchParams.set('_fresh', Date.now().toString(36)); location.replace(u.toString()) } catch { location.reload() } }
  ;(o.reload || (o.hard || again ? fresh : () => location.reload()))()
}
/** (Dec 9) back from a clean start: the address as it was (no "?_fresh=…" left in it) */
export function tidyFreshUrl() {
  try { if (/[?&]_fresh=/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete('_fresh'); history.replaceState(history.state, '', u.pathname + u.search + u.hash) } } catch { /* fine */ }
}
/** move to the new version now (the button): everything kept on the device for the app goes — never the company's
 *  data — and the newest opens from the server */
export async function updateNow(reload?: () => void) {
  await move(pending || null, { hard: true, reload })
}
/* (Dec 9) "Get the latest version" (the account menu): a clean start from the server every time, whatever the check
   says. The app's own copy on this device goes (the service worker's files: never the company's data, never the
   sign-in) and the newest page comes. What clearing the browser's data did by hand, without signing out. With no
   signal it doesn't (the app couldn't open again until the signal's back) */
const FRESH = 'tileos-fresh-start'
export async function freshStart(o: Ask & { reload?: () => void } = {}): Promise<'updating' | 'error'> {
  let s: { to: string } | null
  try { s = await serverNewer(o) } catch { return 'error' }
  try { sessionStorage.setItem(FRESH, o.mine ?? MINE) } catch { /* private window */ }
  if (s) pending = s.to
  await move(s?.to || null, { hard: true, reload: o.reload })
  return 'updating'
}
/** opened right after a clean start that came back on this same version: true once ("You have the newest version") */
export function freshSame(mine = MINE): boolean {
  let was: string | null = null
  try { was = sessionStorage.getItem(FRESH); sessionStorage.removeItem(FRESH) } catch { /* fine */ }
  return was === mine
}
/** "is there a newer one?" — Version in the account menu: a newer one opens right away */
export async function checkNow(o: Ask & { reload?: () => void } = {}): Promise<'same' | 'updating' | 'error'> {
  let s: { to: string } | null
  try { s = await serverNewer(o) } catch { return 'error' }
  if (!s) return 'same'
  pending = s.to
  await move(s.to, { hard: true, reload: o.reload })
  return 'updating'
}
/** look once: 'moved' (it's reloading), 'later' (the button shows; it moves once nothing's going on), 'stuck' (it
 *  moved to that one a moment ago and it didn't take: only the button) */
export async function checkForNewVersion(o: Ask & { idle: () => boolean; reload?: () => void }): Promise<'same' | 'moved' | 'later' | 'stuck' | 'error'> {
  let s: { to: string } | null
  try { s = await serverNewer(o) } catch { return 'error' }
  if (!s) { pending = ''; setReady(false); return 'same' }
  pending = s.to
  const m = readMoved()
  if (m && m.to === s.to && m.from === (o.mine ?? MINE) && Date.now() - m.at < AGAIN_MS) { setReady(true); return 'stuck' }
  if (quietNow(o.idle)) { setReady(false); await move(s.to, { reload: o.reload }); return 'moved' }
  setReady(true)
  return 'later'
}
/** watch for a new version: when it opens, every time it comes back on screen, every minute while it's on screen */
export function watchForNewVersion(idle: () => boolean) {
  if (!onDevice()) return
  const touch = () => noteTouch()
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(k, touch, { capture: true, passive: true })
  let lookedAt = 0
  let waiting: ReturnType<typeof setInterval> | null = null
  /* found one while something was going on: it moves the moment nothing is */
  const waitForQuiet = () => {
    if (waiting) return
    waiting = setInterval(() => {
      if (!pending || moving || !ready) { if (waiting) clearInterval(waiting); waiting = null; return }
      if (document.visibilityState === 'visible' && quietNow(idle)) { if (waiting) clearInterval(waiting); waiting = null; setReady(false); void move(pending) }
    }, 1500)
  }
  const look = async (now = false) => {
    if (moving || document.visibilityState !== 'visible') return
    if (!now && Date.now() - lookedAt < 10000) return
    lookedAt = Date.now()
    const r = await checkForNewVersion({ idle })
    if (r === 'later') waitForQuiet()
  }
  setTimeout(() => { void look(true) }, 600)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { noteShown(); void look(true) } })
  window.addEventListener('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) { noteShown(); void look(true) } })
  window.addEventListener('focus', () => { void look() })
  window.addEventListener('online', () => { void look(true) })
  /* (Dec 7) every half minute while it's on the screen */
  setInterval(() => { void look() }, 30 * 1000)
}
