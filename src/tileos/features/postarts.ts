/* the POs still to make: on the PO list, on top, until an installer has them */
import type { Store } from '@/tileos/store'
import { jobEsts, freeEsts } from './poest'
import { qbWhat } from './qbestlist'
import { askOf } from './postand'

/** (Dec 26, 18:23, Jacob: "How's it going to generate? It's going to go into a draft. I can just approve") a job we got
 *  with no PO for its installer yet: a draft on the list by itself, filled in from its estimate. Tapped: pick him, send */
export type Start = { key: string; name: string; what?: string; date: string; go: () => void }
export function poStarts(s: Store): Start[] {
  const out: Start[] = []
  Object.values(s.jobs).forEach((j) => {
    const q = j.qb
    if (!(q?.ids?.length || q?.po) || ['closeout', 'complete', 'lost'].includes(j.stage) || s.stepRecs[j.id]?.installer?.done) return
    const date = j.stageDates?.won || '', off = q.noPo || []
    const ests = jobEsts(s, j.id).filter((e) => q.po || q.ids!.includes(e.id))
    /* (Dec 26, 22:20, Jacob: "convert the estimate into a PO, not the whole job") approved more than once: each its own draft */
    if (ests.length > 1) {
      freeEsts(s, j.id, { turned: true }).filter((e) => ests.includes(e) && !off.includes(e.id) && !askOf(s, j.id, [e.id])).forEach((e) => out.push({ key: `${j.id}|${e.id}`, name: j.name, what: e.doc ? `Estimate #${e.doc}` : qbWhat(e), date, go: () => s.open({ t: 'book', jobId: j.id, ests: [e.id] }) }))
      return
    }
    if (off.length || s.ipos.some((p) => p.jobId === j.id) || askOf(s, j.id)) return
    out.push({ key: j.id, name: j.name, date, go: () => s.open({ t: 'book', jobId: j.id }) })
  })
  /* accepted in QuickBooks, not a project here yet: made one, then its PO */
  s.tasks.forEach((t) => {
    const est = t.state !== 'done' && t.action?.kind?.startsWith('qbwon:') ? t.action.kind.slice(6) : ''
    if (est) out.push({ key: t.id, name: t.title.replace(/^Start /, '').replace(/\. Its estimate was accepted$/, ''), date: '', go: () => void import('./qbwon').then((m) => m.openWon(est, 'po')) })
  })
  return out
}
