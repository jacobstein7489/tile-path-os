/* A star on a to-do — the ones that matter to you go on top of your list (Today, Coming up, Waiting on others), in
 * Starred. Yours only: nobody else's list changes. Tap it again and it goes back where it was.
 * On a computer the star is right on the line, at its left edge: it shows when you point at a line, and stays on a
 * starred one. A phone shows it on a starred line; you star one from its window (the star at its top). */
import { useStore, meOf } from '@/tileos/store'
import type { PersonKey } from '@/tileos/data/model'

const S = () => useStore.getState()
export const starredBy = (stars: PersonKey[] | undefined, me: PersonKey | null | undefined) => !!me && !!stars?.includes(me)
const flip = (cur: PersonKey[] | undefined, me: PersonKey) => {
  const next = cur?.includes(me) ? cur.filter((p) => p !== me) : [...(cur || []), me]
  return next.length ? next : undefined
}

/** star a task, or take the star off — just for you; nothing pops up */
export function toggleTaskStar(id: string) {
  const me = meOf(S().role)
  S().commit((st) => {
    const t = st.tasks.find((x) => x.id === id)
    if (!t) return
    const next = flip(t.stars, me)
    if (next) t.stars = next
    else delete t.stars
  }, undefined, { undo: false })
}
/** the same for a project's step */
export function toggleStepStar(jobId: string, key: string) {
  const me = meOf(S().role)
  S().commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {})[key] ||= {})
    const next = flip(r.stars, me)
    if (next) r.stars = next
    else delete r.stars
  }, undefined, { undo: false })
}

export type StarPick = { on: boolean; toggle: () => void }
