/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") something changed in
 * QuickBooks itself: an estimate accepted, lost, or changed there is an update here for everyone — and one accepted for
 * a job that isn't a project yet is a to-do to start it. Each thing once, whoever's app sees it first. Amounts are never
 * in it: not everyone sees prices */
import { useStore, meOf, newTask, type Store } from '@/tileos/store'
import { NOW } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'
import type { Notice } from '@/tileos/data/work'
import type { PersonKey } from '@/tileos/data/model'
import { estStanding, fitOf, type QbEst } from './qbscope'
import { scopeFor } from './qbauto'

type W = Pick<Store, 'notices'>
/** an update for everyone, once (the same id from another app is the same update) */
export function tell(s: W, id: string, text: string, o: { jobId?: string; by?: PersonKey; kind?: Notice['kind'] } = {}) {
  if (s.notices.some((n) => n.id === id)) return
  s.notices.unshift({ id, jobId: o.jobId, text, by: o.by, when: 'Just now', kind: o.kind || 'money', unread: true, ...(o.jobId ? { open: { t: 'job', id: o.jobId } } : {}) })
}
export const gotId = (est: string) => `qbn-${est}-got`
export const lostId = (est: string) => `qbn-${est}-lost`
/* its project: the one named on it — not just the customer over the job (that one may be a job of its own) */
const jobOf = (s: Pick<Store, 'jobs'>, e: QbEst) => Object.values(s.jobs).map((j) => ({ j, n: fitOf(j, e) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0]?.j
const nameOf = (e: QbEst) => e.customer.split(':').map((x) => x.trim()).filter(Boolean).pop() || 'A job'

/** what's different in QuickBooks since this app last read it */
export function qbNews(prev: QbEst[], next: QbEst[]) {
  const s0 = useStore.getState()
  if (!REAL.qb || !['owner', 'pm', 'office', 'estimator'].includes(s0.role) || !prev.length) return
  const was = new Map(prev.map((e) => [e.id, e]))
  const diff = next.map((e) => ({ e, w: was.get(e.id) })).filter((x): x is { e: QbEst; w: QbEst } => !!x.w && (estStanding(x.w) !== estStanding(x.e) || Math.abs(x.w.total - x.e.total) >= 0.01))
  /* a great many at once is a cleanup there, not news */
  if (!diff.length || diff.length > 12) return
  const read: string[] = []
  s0.commit((s) => {
    diff.forEach(({ e, w }) => {
      const st = estStanding(e)
      const job = jobOf(s, e)
      const no = e.doc ? ` #${e.doc}` : ''
      if (st !== estStanding(w)) {
        if (st === 'approved') {
          if (s.notices.some((n) => n.id === gotId(e.id))) return
          tell(s, gotId(e.id), `We got ${job?.name || nameOf(e)} · accepted in QuickBooks`, { jobId: job?.id, kind: 'pricing' })
          if (job) read.push(job.id)
          else if (!s.tasks.some((t) => t.action?.kind === `qbwon:${e.id}`)) newTask(s, { jobId: '', title: `Start ${nameOf(e)}. Its estimate was accepted`, type: 'Setup', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'info', where: `Estimate${no}`, action: { label: 'Start the project', kind: `qbwon:${e.id}` }, id: `t-qbwon-${e.id}`, log: [{ date: NOW, who: meOf(s.role), text: 'Accepted in QuickBooks' }] } as Parameters<typeof newTask>[1])
        } else if (st === 'rejected') tell(s, lostId(e.id), `${job?.name || nameOf(e)} · estimate${no} was marked lost in QuickBooks`, { jobId: job?.id, kind: 'pricing' })
        return
      }
      if (job) tell(s, `qbn-${e.id}-${Math.round(e.total * 100)}`, `${job.name} · estimate${no} was changed in QuickBooks`, { jobId: job.id, kind: 'pricing' })
    })
  }, undefined, { undo: false })
  if (['owner', 'pm'].includes(s0.role)) read.forEach((id) => void scopeFor(id, { quiet: true, again: true }))
}
