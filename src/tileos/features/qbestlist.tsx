/* (Dec 25, Jacob: "I want all estimates to come into the system from QuickBooks… Should mirror QuickBooks.") Once
 * QuickBooks is connected, estimates are QuickBooks' own, read by themselves: each one's number, its customer, its date,
 * what it comes to, and where it stands there in QuickBooks' own words (Pending, Accepted, Closed, Rejected). Read when a
 * page opens and every few minutes after; nothing typed in by hand, nothing in QuickBooks changes.
 * (Dec 25, 13:28: "where are the estimates?… duplicate of everything… as you open it up, it looks terrible… once you go
 * into the job, you don't have the estimate") one estimate opens the same way from everywhere — the Estimates page, a
 * project's facts, its Billing — like the estimate in QuickBooks: whose, its number, its date, where it stands, its
 * lines, its total. */
import * as React from 'react'
import { ExternalLink, FileClock, FileCheck2, FileX2, FileText, ChevronDown } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { BC, type BubbleColor } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { md, addDays, TODAY } from '@/tileos/lib/today'
import { qbEstimatesAll, qbEstimatesCached, estStanding, matchScore, type QbEst, QB_EST_CHANGED } from './qbscope'
import { qbLive } from './qbsync'
import { useSales, placesOf } from './reportsales'

export type QbCat = 'sent' | 'approved' | 'lost'
/** where it stands in QuickBooks, in the Estimates page's boxes: Pending approval, Approved (Accepted or Closed), Lost */
export const qbCat = (e: Pick<QbEst, 'status'>): QbCat => { const st = estStanding(e); return st === 'approved' ? 'approved' : st === 'rejected' ? 'lost' : 'sent' }
/** QuickBooks' own word for where it stands: Pending, Accepted, Closed, Rejected */
export const qbWord = (e: Pick<QbEst, 'status'>) => {
  const st = (e.status || '').trim().toLowerCase()
  if (!st) return 'Pending'
  return st === 'converted' ? 'Closed' : st[0].toUpperCase() + st.slice(1)
}
/** each box's little icon and color — the same on a line, in a window and on the box */
export const QB_MARK: Record<QbCat, { icon: React.ReactNode; color: BubbleColor }> = {
  sent: { icon: <FileClock />, color: 'cyan' },
  approved: { icon: <FileCheck2 />, color: 'green' },
  lost: { icon: <FileX2 />, color: 'slate' },
}
/** the last twelve months: where QuickBooks' own list of estimates starts */
export const qbInYear = (e: Pick<QbEst, 'date'>, today = TODAY) => e.date >= addDays(today, -365)
/** "Baron Builders:110 Park Place Lot 1.04" → its job, "110 Park Place Lot 1.04"; and whose it is, "Baron Builders" */
export const qbName = (e: Pick<QbEst, 'customer'>) => { const p = e.customer.split(':').map((x) => x.trim()).filter(Boolean); return { name: p[p.length - 1] || e.customer, of: p.length > 1 ? p[0] : '' } }
/** the project it's for, when it's surely that one (its name or address on it) */
export function qbJobOf(s: Pick<Store, 'jobs'>, e: QbEst): Job | undefined {
  let best: { j: Job; n: number } | undefined
  for (const j of Object.values(s.jobs)) { const n = matchScore(j, e); if (n >= 10 && (!best || n > best.n)) best = { j, n } }
  return best?.j
}
/** a project's estimates in QuickBooks (surely its: its name or its address on them), the newest first */
export const qbOfJob = (job: Pick<Job, 'name' | 'address' | 'client'>, list: QbEst[]) =>
  list.filter((e) => matchScore(job, e) >= 10).sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))
/** its own page in QuickBooks */
export const qbLink = (e: Pick<QbEst, 'id'>) => `https://app.qbo.intuit.com/app/estimate?txnId=${encodeURIComponent(e.id)}`
/** a day: "Nov 18" — another year: "Nov 18, 2025" */
export const qbDay = (iso: string) => (!iso ? '' : iso.slice(0, 4) === TODAY.slice(0, 4) ? md(iso) : `${md(iso)}, ${iso.slice(0, 4)}`)
/** its little icon, in its color */
export function QbMark({ cat, className }: { cat: QbCat; className?: string }) {
  return <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4', className)} style={{ color: BC[QB_MARK[cat].color].solid }} aria-hidden data-qb-mark={cat}>{QB_MARK[cat].icon}</span>
}

export type QbList = { state: 'off' | 'loading' | 'ok' | 'error'; list: QbEst[]; why?: string; detail?: string; refresh: () => void }
/* the last answer, so a page opened again starts where it was (no flash of the other list) */
let lastState: QbList['state'] = 'off'
/** QuickBooks' estimates, read when a page opens (kept ten minutes for every page that asks) and again every five
 *  minutes while it's open, and right after one goes in from Tile OS. Not connected: 'off' */
export function useQbEstimates(): QbList {
  const [st, setSt] = React.useState<Omit<QbList, 'refresh'>>(() => {
    const fresh = qbEstimatesCached()
    if (fresh) return { state: 'ok', list: fresh }
    return { state: REAL.qb?.estimates && (qbLive() || lastState !== 'off') ? 'loading' : 'off', list: [] }
  })
  const load = React.useCallback((force: boolean) => {
    if (!REAL.qb?.estimates) return false
    setSt((x) => (x.state === 'ok' ? x : { ...x, state: 'loading' }))
    void qbEstimatesAll(force).then((r) => {
      const next: Omit<QbList, 'refresh'> = r.ok ? { state: 'ok', list: r.list } : { state: r.why === 'notconnected' || r.why === 'nokeys' ? 'off' : 'error', list: [], why: r.why, detail: r.detail }
      lastState = next.state
      /* a read again that didn't come through keeps what was read before (never a page that flips over a blip) */
      setSt((x) => (!r.ok && next.state === 'error' && x.state === 'ok' && x.list.length ? x : next))
    })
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

/* the facts on top, each with its name over it — the same as a project's (Customer, Address, Installer, Dates) */
const FACT_NAME = 'block text-[0.75rem] leading-4 text-muted max-sm:text-[0.8125rem] max-sm:leading-6'
const FACT_VAL = 'mt-0.5 flex min-w-0 items-center gap-1.5 text-[0.9375rem] leading-6 text-ink max-sm:mt-0'

/** one QuickBooks estimate, read only, the way QuickBooks shows it: whose it is, its number, its date, where it stands,
 *  its lines and its total — QuickBooks' own page and the project it's for one tap away */
export function QbEstWindow({ id, ids, level }: { id: string; /** the job's estimates (the newest first), to pick between */ ids?: string[]; level: number }) {
  const s = useStore()
  const [cur, setCur] = React.useState(id)
  const [all, setAll] = React.useState<QbEst[] | null | undefined>(() => qbEstimatesCached() || undefined)
  React.useEffect(() => { void qbEstimatesAll(false).then((r) => setAll(r.ok ? r.list : null)) }, [])
  const e = all === undefined ? undefined : all?.find((x) => x.id === cur) || null
  const sib = (ids || []).map((x) => all?.find((y) => y.id === x)).filter((x): x is QbEst => !!x)
  /* whose it is and the job, the way QuickBooks files them (the customer it's under is the builder) */
  const sales = useSales((x) => x.sales)
  const pl = sales ? placesOf(sales) : null
  const nm = e ? (pl ? { name: pl.job(e.customerId, e.customer), of: pl.builder(e.customerId, e.customer) } : qbName(e)) : { name: 'Estimate', of: '' }
  const job = e ? qbJobOf(s, e) : undefined
  const ours = s.estimates.find((x) => x.qb?.id === cur)
  const cat = e ? qbCat(e) : 'sent'
  const lines = (e?.lines || []).filter((l) => l.amount || l.desc)
  /* only the columns QuickBooks has something in */
  const items = lines.some((l) => l.item)
  const qtys = lines.some((l) => l.qty || l.rate)
  const cols = ['minmax(0,1fr)', items ? 'minmax(0,0.55fr)' : '', qtys ? '4rem 6rem' : '', '7rem'].filter(Boolean).join(' ')
  /* a line's group (QuickBooks' bundles): its name once, over its lines */
  const groupAt = (i: number) => (lines[i].group && lines[i].group !== lines[i - 1]?.group ? lines[i].group : '')
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={nm.name}
      inlineClose
      fit
      footer={e ? (
        <div className="flex w-full flex-wrap items-center justify-end gap-2 max-sm:flex-col-reverse max-sm:items-stretch">
          {ours && <Button onClick={() => s.open({ t: 'estimate', id: ours.id })} className="max-sm:w-full" data-qb-est-ours>Open in Tile OS</Button>}
          {job && <Button onClick={() => { s.closeAll(); s.go({ page: 'job', id: job.id }) }} className="max-sm:w-full" data-qb-est-job>Open the project</Button>}
          <a href={qbLink(e)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand-600 px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-brand-700 max-sm:w-full" data-qb-est-open><ExternalLink className="h-4 w-4" />Open in QuickBooks</a>
        </div>
      ) : undefined}
    >
      <div className="flex flex-col gap-5 px-6 pb-6 pt-1 max-sm:px-4" data-qb-est={cur}>
        {e === undefined && <div className="py-6 text-[0.9375rem] text-muted">Reading it from QuickBooks</div>}
        {e === null && <div className="py-6 text-[0.9375rem] text-muted">QuickBooks didn’t give this estimate back. It may have been deleted there.</div>}
        {e && (
          <>
            {/* (Dec 25) a job with more than one estimate in QuickBooks (a revision, another option): one at a time, the
                others one pick away in the place of its number — never the same job listed twice */}
            <dl className="m-0 flex min-w-0 flex-wrap gap-x-10 gap-y-3 max-sm:grid max-sm:grid-cols-[5.5rem_minmax(0,1fr)] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 [&>div]:min-w-0 max-sm:[&>div]:contents" data-qb-est-facts>
              {nm.of && nm.of !== nm.name && <div><dt className={FACT_NAME}>Customer</dt><dd className={cn('m-0', FACT_VAL)}>{nm.of}</dd></div>}
              {sib.length > 1 ? (
                <div>
                  <dt className={cn(FACT_NAME, 'max-sm:col-span-2')}>Estimate</dt>
                  <dd className="m-0 mt-0.5 min-w-0 max-sm:col-span-2 max-sm:-mt-1">
                    <label className="relative flex min-w-0 items-center" data-qb-est-pick>
                      <span className="sr-only">Which estimate</span>
                      <select value={cur} onChange={(ev) => setCur(ev.target.value)} className="h-9 w-full min-w-0 appearance-none rounded-lg border border-line bg-white pl-3 pr-9 text-[0.9375rem] font-medium tnum text-ink outline-none transition-colors hover:border-[#cfc8bc] focus-visible:border-brand-600">
                        {sib.map((x) => <option key={x.id} value={x.id}>{[x.doc ? `#${x.doc}` : 'No number', qbDay(x.date), fmtMoney(x.total)].join(' · ')}</option>)}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted" aria-hidden />
                    </label>
                  </dd>
                </div>
              ) : (
                <>
                  <div><dt className={FACT_NAME}>Estimate no.</dt><dd className={cn('m-0 tnum', FACT_VAL)} data-qb-est-no>{e.doc ? `#${e.doc}` : 'No number'}</dd></div>
                  <div><dt className={FACT_NAME}>Date</dt><dd className={cn('m-0', FACT_VAL)}>{qbDay(e.date)}</dd></div>
                </>
              )}
              <div><dt className={FACT_NAME}>Status</dt><dd className={cn('m-0', FACT_VAL)}><QbMark cat={cat} /><span data-qb-est-state={qbWord(e)}>{qbWord(e)}</span></dd></div>
            </dl>
            {/* the lines, the way QuickBooks lists them: Product or service · Description · Qty · Rate · Amount */}
            <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-qb-est-lines>
              <div className="grid h-10 items-center gap-x-4 bg-wash px-4 text-[0.8125rem] font-semibold text-ink-2 max-sm:hidden" style={{ gridTemplateColumns: cols }}>
                <span>Description</span>
                {items && <span>Product or service</span>}
                {qtys && <><span className="text-right">Qty</span><span className="text-right">Rate</span></>}
                <span className="text-right">Amount</span>
              </div>
              {!lines.length && <div className="px-4 py-3 text-[0.9375rem] text-muted">No lines on it in QuickBooks.</div>}
              {lines.map((l, i) => (
                <React.Fragment key={i}>
                  {groupAt(i) && <div className="border-t border-line-2 bg-wash px-4 py-2 text-[0.8125rem] font-semibold text-ink-2" data-qb-est-group>{groupAt(i)}</div>}
                  <div className="grid items-baseline gap-x-4 border-t border-line-2 px-4 py-2.5 text-[0.9375rem] max-sm:hidden" style={{ gridTemplateColumns: cols }} data-qb-est-line>
                    <span className="min-w-0 whitespace-pre-line break-words text-ink">{l.desc || l.item}</span>
                    {items && <span className="min-w-0 break-words text-ink-2">{l.desc ? l.item || '' : ''}</span>}
                    {qtys && <><span className="text-right tnum text-ink-2">{l.qty ? l.qty.toLocaleString('en-US') : ''}</span><span className="text-right tnum text-ink-2">{l.rate ? fmtMoney(l.rate, { cents: true }) : ''}</span></>}
                    <span className="text-right tnum text-ink">{l.amount ? fmtMoney(l.amount, { cents: true }) : ''}</span>
                  </div>
                  {/* a phone: what it is, then how many × the rate, and the amount */}
                  <div className="border-t border-line-2 px-4 py-2.5 sm:hidden">
                    <div className="whitespace-pre-line break-words text-[0.9375rem] text-ink">{l.desc || l.item}</div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[0.8125rem]">
                      <span className="text-muted">{[l.desc ? l.item : '', l.qty && l.rate ? `${l.qty.toLocaleString('en-US')} × ${fmtMoney(l.rate, { cents: true })}` : ''].filter(Boolean).join(' · ')}</span>
                      <span className="tnum text-[0.9375rem] text-ink">{l.amount ? fmtMoney(l.amount, { cents: true }) : ''}</span>
                    </div>
                  </div>
                </React.Fragment>
              ))}
              <div className="flex items-baseline justify-end gap-6 border-t border-line bg-wash px-4 py-3 text-[0.9375rem] font-semibold text-ink">
                <span>Total</span><span className="tnum text-[1.0625rem]" data-qb-est-total>{fmtMoney(e.total, { cents: true })}</span>
              </div>
            </div>
            {e.memo && (
              <div className="flex gap-2.5 text-[0.9375rem] text-ink-2" data-qb-est-memo>
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-faint" aria-hidden />
                <span className="min-w-0 whitespace-pre-line break-words">{e.memo}</span>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
