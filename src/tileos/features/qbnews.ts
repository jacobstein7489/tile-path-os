/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") something changed in
 * QuickBooks itself: an estimate accepted, lost, or changed there is an update here for everyone — and one accepted for
 * a job that isn't a project yet is a to-do to start it. Each thing once, whoever's app sees it first. Amounts are never
 * in it: not everyone sees prices */
import { useStore, meOf, newTask, addHist, type Store } from '@/tileos/store'
import { NOW } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'
import type { Notice } from '@/tileos/data/work'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import { approvedFor, estStanding, fitOf, qbEstimatesCached, type QbEst } from './qbscope'
import { scopeFor } from './qbauto'
import { estMoves } from '@/lib/estdiff'

type W = Pick<Store, 'notices'>
/** an update for everyone, once (the same id from another app is the same update) */
export function tell(s: W, id: string, text: string, o: { jobId?: string; by?: PersonKey; kind?: Notice['kind']; /** an answer that came in by itself */ answer?: Notice['answer']; /** what it opens (none said: the project) */ open?: Notice['open']; /** the whole team hears it, on their phones too */ team?: boolean; /** only them */ for?: PersonKey[] } = {}) {
  if (s.notices.some((n) => n.id === id)) return
  s.notices.unshift({ id, jobId: o.jobId, text, by: o.by, when: 'Just now', kind: o.kind || 'money', unread: true, ...(o.answer ? { answer: o.answer } : {}), ...(o.team ? { team: true } : {}), ...(o.for ? { for: o.for } : {}), ...(o.open || o.jobId ? { open: o.open || { t: 'job', id: o.jobId } } : {}) })
}
export const gotId = (est: string) => `qbn-${est}-got`
export const lostId = (est: string) => `qbn-${est}-lost`
/* its project: the one named on it — not just the customer over the job (that one may be a job of its own) */
const jobOf = (s: Pick<Store, 'jobs'>, e: QbEst) => Object.values(s.jobs).map((j) => ({ j, n: fitOf(j, e) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0]?.j
const nameOf = (e: QbEst) => e.customer.split(':').map((x) => x.trim()).filter(Boolean).pop() || 'A job'

const PRICING = ['request', 'estimating', 'proposal', 'followup', 'lost']
/** more work on a job whose installer has his PO: a to-do to add it (done by itself once it's on his PO) */
export function morePO(s: Store, jobId: string, doc?: string) {
  const his = s.ipos.find((p) => p.jobId === jobId && !p.extra && ['Sent', 'Accepted'].includes(p.status))
  if (!his || s.tasks.some((t) => t.state !== 'done' && t.action?.kind === `pomore:${jobId}`)) return
  newTask(s, { jobId, title: `Add the new estimate to ${PEOPLE[his.crew]?.short || 'his'}’s PO`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'info', where: doc ? `Estimate #${doc}` : his.id, action: { label: 'Open', kind: `pomore:${jobId}` } })
}

/** (Dec 31) what changed in it, kept with it: who, when, each line before and now. Once, whoever's app sees it first. Whether there was anything */
const KEEP = 12
function keepChange(s: Store, was: QbEst, e: QbEst, who: PersonKey | 'system'): boolean {
  const list = s.estLog?.[e.id] || [], unit = (item?: string) => s.items.find((i) => i.qb === item || i.name === item)?.unit || '', moves = estMoves(was, e, unit)
  if (!moves.length || (list[0] && Math.abs(list[0].now - e.total) < 0.01 && JSON.stringify(list[0].moves) === JSON.stringify(moves))) return false
  ;(s.estLog ||= {})[e.id] = [{ at: new Date().toISOString(), who, was: was.total, now: e.total, moves: moves.slice(0, 60) }, ...list].slice(0, KEEP)
  return true
}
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
          tell(s, gotId(e.id), `${job?.name || nameOf(e)} is approved · accepted in QuickBooks`, { jobId: job?.id, kind: 'pricing' })
          const j = job && s.jobs[job.id]
          /* finished: told, nothing to start */
          if (j && ['closeout', 'complete'].includes(j.stage)) return
          if (j && !PRICING.includes(j.stage)) {
            /* a job that's going: its estimate, by number, so its PO is a draft on the list by itself (features/pos). His PO is
               out already: the new work goes on it */
            j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), e.id])) }
            read.push(j.id)
            morePO(s, j.id, e.doc)
          } else if (!s.tasks.some((t) => t.action?.kind === `qbwon:${e.id}`)) newTask(s, { jobId: j?.id || '', title: `Start ${j?.name || nameOf(e)}. Its estimate was accepted`, type: 'Setup', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'info', where: `Estimate${no}`, action: { label: 'Start the project', kind: `qbwon:${e.id}` }, id: `t-qbwon-${e.id}`, log: [{ date: NOW, who: meOf(s.role), text: 'Accepted in QuickBooks' }] } as Parameters<typeof newTask>[1])
        } else if (st === 'rejected') tell(s, lostId(e.id), `${job?.name || nameOf(e)} · estimate${no} was marked lost in QuickBooks`, { jobId: job?.id, kind: 'pricing' })
        return
      }
      keepChange(s, w, e, 'system')
      if (job) tell(s, `qbn-${e.id}-${Math.round(e.total * 100)}`, `${job.name} · estimate${no} was changed in QuickBooks`, { jobId: job.id, kind: 'pricing', open: { t: 'estlog', id: e.id } })
    })
  }, undefined, { undo: false })
  if (['owner', 'pm'].includes(s0.role)) read.forEach((id) => void scopeFor(id, { quiet: true, again: true }))
}

/** (Dec 27) one just changed from here (features/estwrite): everyone sees it, once — and a yes that was changed changes
 *  what the job is for, when that was exactly its approved estimates */
export function estChanged(was: QbEst | undefined, e: QbEst) {
  if (!was) return
  const same = Math.abs(was.total - e.total) < 0.01
  useStore.getState().commit((s) => {
    const me = meOf(s.role), no = e.doc ? ` #${e.doc}` : '', kept = keepChange(s, was, e, me), open = { t: 'estlog', id: e.id }
    const job = jobOf(s, e)
    const j = job && s.jobs[job.id]
    if (!j || (same && !kept)) return
    tell(s, `qbn-${e.id}-${same ? Date.now() : Math.round(e.total * 100)}`, `${j.name} · estimate${no} was changed`, { jobId: j.id, by: me, kind: 'pricing', open })
    if (same) { addHist(s, j.id, { who: me, kind: 'pricing', title: `Estimate${no} changed, the same total`, ref: open }); return }
    if (estStanding(e) === 'approved') {
      const now = approvedFor(j, qbEstimatesCached() || []).reduce((n, x) => n + (x.id === e.id ? e.total : x.total), 0)
      if (j.contract && Math.abs(j.contract - (now - e.total + was.total)) < 1) j.contract = Math.round(now * 100) / 100
    }
    addHist(s, j.id, { who: me, kind: 'pricing', title: `Estimate${no} changed · ${fmtMoney(was.total)} → ${fmtMoney(e.total)}`, ref: open })
  }, undefined, { undo: false })
}
