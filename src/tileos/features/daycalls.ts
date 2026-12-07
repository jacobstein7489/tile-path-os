/* (Dec 7) Your day: who you've called today — kept on this phone or computer, so Start the calls goes on from the next
 * one (and the card on Today says how many are done). A new day starts with nobody called */
import { create } from 'zustand'
import { TODAY } from '@/tileos/lib/today'

const keyOf = (me: string) => `tileos-calls:${me}:${TODAY}`
/* (a private window keeps no storage: then for as long as the app is open) */
const mem: Record<string, string[]> = {}
/** a call marked done: the card and the window look again */
export const useCalled = create<{ n: number }>(() => ({ n: 0 }))
/** the people called today (their Talk to keys) */
export function calledToday(me: string): string[] {
  try {
    const raw = localStorage.getItem(keyOf(me))
    if (raw == null) return mem[keyOf(me)] || []
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return mem[keyOf(me)] || [] }
}
export function markCalled(me: string, who: string) {
  const l = calledToday(me)
  if (l.includes(who)) return
  const next = [...l, who]
  mem[keyOf(me)] = next
  try { localStorage.setItem(keyOf(me), JSON.stringify(next)) } catch { /* a private window: kept in memory */ }
  useCalled.setState((x) => ({ n: x.n + 1 }))
}
