/* (Dec 7) A window docked beside its list, on a computer: Today's list on the left, the to-do you picked on the right
 * (the Inbox the same: the list, and what you opened beside it). It's the same window as everywhere (its Modal), drawn
 * in the page instead of over it — nothing covers the list, and the next one is one click away.
 *   · the page says where it goes (its element) while it's on the screen — a phone never has one
 *   · a window opened from the list goes there, in place of the one there (one at a time)
 *   · a window opened from inside it (the project, a month to pick from) opens over the page as always — its ✕ closes it
 *     back to the page, the one beside the list still there
 *   · closed (done, moved, handed on): the page opens the next one in its place */
import * as React from 'react'

export type DockHost = {
  el: HTMLElement
  /** whose dock it is: Today's, the Inbox's */
  ctx: 'today' | 'inbox' | 'projects'
}
let host: DockHost | null = null
const subs = new Set<() => void>()
export function setDockHost(h: DockHost | null) {
  if (host === h || (host && h && host.el === h.el && host.ctx === h.ctx)) return
  host = h
  subs.forEach((f) => f())
}
export const dockHost = () => host
export function useDockHost(): DockHost | null {
  return React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => host, () => null)
}

/** the windows that dock: what opens from a line on Today (a to-do, a step, a meeting, the lists of many) — never a
 *  big one (a project, an estimate), which opens over the page */
export const DOCKS = new Set(['task', 'step', 'event', 'todos', 'asks', 'touchups', 'dailies', 'daily', 'crewreport', 'trips', 'stepbatch', 'rounds', 'checkin', 'payweek', 'daycalls', 'daysites', 'review', 'theirline'])

/* (Dec 7) closed by you (its ✕): the list takes the whole width, and nothing opens beside it by itself — until you
   open one from the list. Kept on this computer: closed stays closed next time */
const SHUT_KEY = 'tileos-dock-shut'
let shut = (() => { try { return localStorage.getItem(SHUT_KEY) === '1' } catch { return false } })()
const shutSubs = new Set<() => void>()
function setShut(v: boolean) {
  if (shut === v) return
  shut = v
  try { localStorage.setItem(SHUT_KEY, v ? '1' : '0') } catch { /* this computer only */ }
  shutSubs.forEach((f) => f())
}
/** close the window beside the list (its ✕) */
export const shutDock = () => setShut(true)
export const dockShut = () => shut
export function useDockShut(): boolean {
  return React.useSyncExternalStore((f) => { shutSubs.add(f); return () => { shutSubs.delete(f) } }, () => shut, () => false)
}

/* a click on the list (or Enter on one of its lines): what it opens goes beside the list. Set while the click runs —
   the window is opened in the same moment, by the line's own click */
let fromList = false
export function touchedList() {
  fromList = true
  setShut(false)
  setTimeout(() => { fromList = false }, 0)
}
export const fromTheList = () => fromList

/* (Dec 10) A project's To do, on a computer: what's opened from its list goes beside it, inside the project's window —
 * the same as Today, in its own place (Today's stays as it is behind the project). Opened from anywhere else in the
 * project (its top, its other tabs): over it, as always */
let inHost: HTMLElement | null = null
const inSubs = new Set<() => void>()
export function setInsideHost(el: HTMLElement | null) {
  if (inHost === el) return
  inHost = el
  inSubs.forEach((f) => f())
}
export const insideHost = () => inHost
export function useInsideHost(): HTMLElement | null {
  return React.useSyncExternalStore((f) => { inSubs.add(f); return () => { inSubs.delete(f) } }, () => inHost, () => null)
}
/* a click on the project's To do list: what it opens goes beside it (set while the click runs) */
let fromInside = false
export function touchedInside() {
  fromInside = true
  setTimeout(() => { fromInside = false }, 0)
}
export const fromTheInside = () => fromInside
/** how many windows are over the page — one beside its list is part of the page, not over it (the pop-ups that wait
 *  for no window to be open, the update that waits for a quiet moment, go by this) */
export const windowsOver = (modals: readonly object[]) => (modals as { dock?: boolean }[]).filter((m) => !m.dock).length
/** the window beside the list is being used right now: a box in it has the cursor, or a note is half written. (Dec 7)
 *  A button clicked in it last (it keeps the focus) isn't using it — that kept the app from moving to a new version
 *  all day on a computer */
export function dockBusy(): boolean {
  const el = host?.el
  if (!el || typeof document === 'undefined') return false
  const a = document.activeElement as HTMLElement | null
  if (a && el.contains(a) && (a.tagName === 'TEXTAREA' || a.isContentEditable || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|submit|reset|range|color|file|image)$/i.test((a as HTMLInputElement).type)))) return true
  return Array.from(el.querySelectorAll('input, textarea')).some((x) => !!(x as HTMLInputElement).value?.trim())
}
/** what a list says on its element, so a click on it docks what it opens */
export const listDockProps = {
  onClickCapture: () => touchedList(),
  onKeyDownCapture: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') touchedList() },
}
