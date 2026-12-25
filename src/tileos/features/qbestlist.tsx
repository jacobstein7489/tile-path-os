/* (Dec 25, Jacob: "I want all estimates to come into the system from QuickBooks… It looks like we brought in manually
 * all the stuff… I want everything should come in from QuickBooks. Should mirror QuickBooks.") Once QuickBooks is
 * connected, the Estimates page shows QuickBooks' own estimates, by themselves: each one's number, its customer, its
 * date, what it comes to, and where it stands there — waiting for a yes (Pending), approved (Accepted, or Closed: made
 * into an invoice), turned down (Rejected). Read when the page opens and every few minutes after; nothing typed in by
 * hand, nothing in QuickBooks changes. The ones still being priced in Tile OS (a request, the takeoff, the reviews)
 * stay Tile OS's own until they go out: sending one puts it in QuickBooks, and from then on QuickBooks' copy is the one
 * shown (a tap still opens Tile OS's, with its revisions and notes). */
import * as React from 'react'
import { ExternalLink } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { md, addDays, TODAY } from '@/tileos/lib/today'
import { WAIT_DAYS } from './reportsales'
import { qbEstimatesAll, estStanding, matchScore, type QbEst, QB_EST_CHANGED } from './qbscope'

export type QbCat = 'sent' | 'approved' | 'lost'
/** where it stands in QuickBooks, in the page's own groups */
export const qbCat = (e: Pick<QbEst, 'status'>): QbCat => { const st = estStanding(e); return st === 'approved' ? 'approved' : st === 'rejected' ? 'lost' : 'sent' }
/** what Estimates lists, the same as the win rate in Reports: waiting for a yes, sent in the last six months (older:
 *  no answer, not chased); approved and turned down, the last twelve months (where QuickBooks' own list starts too) */
export const qbListed = (e: QbEst, today = TODAY) => e.date >= addDays(today, qbCat(e) === 'sent' ? -WAIT_DAYS : -365)
export const QB_WORD: Record<QbCat, string> = { sent: 'Waiting for a yes', approved: 'Approved', lost: 'Turned down' }
/** "Baron Builders:110 Park Place Lot 1.04" → its job, "110 Park Place Lot 1.04"; and whose it is, "Baron Builders" */
export const qbName = (e: Pick<QbEst, 'customer'>) => { const p = e.customer.split(':').map((x) => x.trim()).filter(Boolean); return { name: p[p.length - 1] || e.customer, of: p.length > 1 ? p[0] : '' } }
/** the project it's for, when it's surely that one (its name or address on it) */
export function qbJobOf(s: Pick<Store, 'jobs'>, e: QbEst): Job | undefined {
  let best: { j: Job; n: number } | undefined
  for (const j of Object.values(s.jobs)) { const n = matchScore(j, e); if (n >= 10 && (!best || n > best.n)) best = { j, n } }
  return best?.j
}
/** its own page in QuickBooks */
export const qbLink = (e: Pick<QbEst, 'id'>) => `https://app.qbo.intuit.com/app/estimate?txnId=${encodeURIComponent(e.id)}`

export type QbList = { state: 'off' | 'loading' | 'ok' | 'error'; list: QbEst[]; why?: string; refresh: () => void }
/** QuickBooks' estimates, read when the page opens (kept ten minutes for every page that asks) and again every five
 *  minutes while it's open. Not connected: 'off', and the page is Tile OS's own list as before */
export function useQbEstimates(): QbList {
  const [st, setSt] = React.useState<Omit<QbList, 'refresh'>>({ state: 'off', list: [] })
  const load = React.useCallback((force: boolean) => {
    if (!REAL.qb?.estimates) return false
    setSt((x) => (x.state === 'ok' ? x : { ...x, state: 'loading' }))
    void qbEstimatesAll(force).then((r) => setSt(r.ok ? { state: 'ok', list: r.list } : { state: r.why === 'notconnected' || r.why === 'nokeys' ? 'off' : 'error', list: [], why: r.why }))
    return true
  }, [])
  React.useEffect(() => {
    /* the real app connects a moment after it opens: wait for it (half a minute at most) */
    let tries = 0
    let wait: ReturnType<typeof setInterval> | null = null
    if (!load(false)) wait = setInterval(() => { if (load(false) || ++tries > 15) { clearInterval(wait!); wait = null } }, 2000)
    const again = setInterval(() => load(true), 5 * 60e3)
    const changed = () => { load(true) }
    window.addEventListener(QB_EST_CHANGED, changed)
    return () => { if (wait) clearInterval(wait); clearInterval(again); window.removeEventListener(QB_EST_CHANGED, changed) }
  }, [load])
  return { ...st, refresh: () => { load(true) } }
}

/** one QuickBooks estimate, read only: its lines, what it comes to, where it stands — the project it's for, and
 *  QuickBooks' own page */
export function QbEstWindow({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const [e, setE] = React.useState<QbEst | null | undefined>(undefined)
  React.useEffect(() => { void qbEstimatesAll(false).then((r) => setE(r.ok ? r.list.find((x) => x.id === id) || null : null)) }, [id])
  const nm = e ? qbName(e) : { name: 'Estimate', of: '' }
  const job = e ? qbJobOf(s, e) : undefined
  const cat = e ? qbCat(e) : 'sent'
  return (
    <Modal level={level} size="md" onClose={s.close} title={nm.name} inlineClose>
      <div className="flex flex-col gap-4 p-6 max-sm:p-4" data-qb-est={id}>
        {e && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-[0.9375rem] text-muted">{[e.doc ? `#${e.doc}` : '', nm.of, e.date ? md(e.date) : ''].filter(Boolean).join(' · ')}</span>
            <span className={cn('text-[0.9375rem] font-medium', cat === 'approved' ? 'text-ok-700' : cat === 'lost' ? 'text-muted' : 'text-ink')} data-qb-est-state={cat}>{QB_WORD[cat]}</span>
          </div>
        )}
        {e === undefined && <div className="text-[0.9375rem] text-muted">Reading it from QuickBooks</div>}
        {e === null && <div className="text-[0.9375rem] text-muted">QuickBooks didn’t give this estimate back. It may have been deleted there.</div>}
        {e && (
          <div className="overflow-hidden rounded-xl border border-line" data-qb-est-lines>
            {e.lines.filter((l) => l.amount || l.desc).map((l, i) => (
              <div key={i} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 px-4 py-2.5 text-[0.9375rem]', i > 0 && 'border-t border-line-2')}>
                <span className="min-w-0 break-words text-ink">{l.desc || l.item}{l.qty && l.rate ? <span className="text-muted"> · {l.qty} × {fmtMoney(l.rate)}</span> : null}</span>
                <span className="tnum text-ink">{l.amount ? fmtMoney(l.amount) : ''}</span>
              </div>
            ))}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-t border-line bg-wash px-4 py-3 text-[0.9375rem] font-semibold text-ink"><span>Total</span><span className="tnum" data-qb-est-total>{fmtMoney(e.total)}</span></div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {job && <Button variant="primary" onClick={() => { s.close(); s.go({ page: 'job', id: job.id }) }} data-qb-est-job>Open {job.name}</Button>}
          {e && <a href={qbLink(e)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full bg-wash-2 px-4 text-[0.9375rem] font-medium text-ink" data-qb-est-open><ExternalLink className="h-4 w-4" />Open in QuickBooks</a>}
        </div>
      </div>
    </Modal>
  )
}
