/* (Dec 1) Ignore: something the app put on your Today that you're not going to do — "Add the estimate" on old projects,
 * a check-in you don't need — off your own list for good, without saying it's done. It stays on the project (anyone
 * can still do it there); it's only off the Today of whoever ignored it. Undo in the pop-up. */
import { useStore, meOf, type Store } from '@/tileos/store'
import { TODAY } from '@/tileos/lib/today'
import type { PersonKey } from '@/tileos/data/model'

export const ignoreKey = (me: PersonKey, what: string) => `${me}|${what}`
/** a step on a project: "step:<project>:<step>"; something to check in on: "ci:<its key>" */
export const stepIgnore = (jobId: string, k: string) => `step:${jobId}:${k}`
export const checkIgnore = (key: string) => `ci:${key}`
/** (Dec 8) someone else's to-dos, reviewed: "review:<who>" — off your Today till tomorrow */
export const reviewIgnore = (who: string) => `review:${who}`
export function reviewedToday(s: Pick<Store, 'ignored'>, me: PersonKey | null | undefined, who: string): boolean {
  return !!me && s.ignored?.[ignoreKey(me, reviewIgnore(who))]?.day === TODAY
}
/** (Dec 23) when you looked over their list today (ms) — null: not today. One looked over before the time was kept:
 *  nothing counts as new after it */
export function reviewedSince(s: Pick<Store, 'ignored'>, me: PersonKey | null | undefined, who: string): number | null {
  const r = me ? s.ignored?.[ignoreKey(me, reviewIgnore(who))] : undefined
  return r?.day === TODAY ? (r.at ?? Number.MAX_SAFE_INTEGER) : null
}
export function isIgnored(s: Pick<Store, 'ignored'>, me: PersonKey | null | undefined, what: string): boolean {
  return !!me && !!s.ignored?.[ignoreKey(me, what)]
}
/** off your Today, for good (Undo in the pop-up) */
export function ignoreThings(whats: string[], sub = 'Off your Today. It’s still on the project.') {
  if (!whats.length) return
  const st = useStore.getState()
  const me = meOf(st.role)
  st.commit((s) => {
    s.ignored ||= {}
    whats.forEach((w) => { s.ignored[ignoreKey(me, w)] = { day: TODAY } })
  }, 'Ignored', { tone: 'done', sub, undo: true })
}
