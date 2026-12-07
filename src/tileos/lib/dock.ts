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
  ctx: 'today' | 'inbox'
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
export const DOCKS = new Set(['task', 'step', 'event', 'todos', 'touchups', 'dailies', 'daily', 'crewreport', 'trips', 'stepbatch', 'rounds', 'checkin', 'payweek'])

/* a click on the list (or Enter on one of its lines): what it opens goes beside the list. Set while the click runs —
   the window is opened in the same moment, by the line's own click */
let fromList = false
export function touchedList() {
  fromList = true
  setTimeout(() => { fromList = false }, 0)
}
export const fromTheList = () => fromList
/** how many windows are over the page — one beside its list is part of the page, not over it (the pop-ups that wait
 *  for no window to be open, the update that waits for a quiet moment, go by this) */
export const windowsOver = (modals: readonly object[]) => (modals as { dock?: boolean }[]).filter((m) => !m.dock).length
/** the window beside the list is being used right now: something in it has the cursor, or a note is half written */
export function dockBusy(): boolean {
  const el = host?.el
  if (!el || typeof document === 'undefined') return false
  if (el.contains(document.activeElement) && document.activeElement !== document.body) return true
  return Array.from(el.querySelectorAll('input, textarea')).some((x) => !!(x as HTMLInputElement).value?.trim())
}
/** what a list says on its element, so a click on it docks what it opens */
export const listDockProps = {
  onClickCapture: () => touchedList(),
  onKeyDownCapture: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') touchedList() },
}
